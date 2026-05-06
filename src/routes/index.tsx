import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Plus, Activity, Settings as SettingsIcon, Save, FolderOpen, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SkeletonStage } from "@/components/SkeletonStage";
import { MappingCard } from "@/components/MappingCard";
import { SettingsPanel } from "@/components/SettingsPanel";
import { LiveValueTable } from "@/components/LiveValueTable";
import { CalibrationDialog } from "@/components/CalibrationDialog";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  createPersistedAppStatePayload,
  getHydrationSafeInitialAppState,
  loadPersistedAppState,
  parsePersistedAppState,
  savePersistedAppState,
} from "@/lib/app-persistence";
import {
  LANDMARKS,
  defaultMappingTitleFromSource,
  defaultValueRangeByAxis,
  patchMappingAxisRange,
  type Mapping,
  type LandmarkId,
  type ValueAxis,
} from "@/lib/mock-data";
import {
  isWorkerRuntimeMode,
  sendMappings,
  sendSettings,
  useRuntimeBridge,
} from "@/lib/runtime-bridge";
import { isLikelyIacMidiPort } from "@/lib/runtime-constants";

export const Route = createFileRoute("/")({
  component: Index,
});

const DOWNLOAD_MAC_URL = "https://birdseye.studio/tools/motomi/Motomi-0.1.0-arm64.dmg";
const DOWNLOAD_WINDOWS_URL = "https://birdseye.studio/tools/motomi/Motomi%20Setup%200.1.0.exe";

/** Stable while only display fields (e.g. name) change — keeps stage memoization from thrashing. */
function mappingsStageSignature(mappings: Mapping[]): string {
  return mappings
    .map((m) => `${m.id}\t${m.active}\t${m.source}\t${m.axis}\t${m.distanceTo ?? ""}`)
    .join("\n");
}

/** Stable while MIDI / tracking inputs unchanged — worker + calibration memoization. */
function mappingsRuntimeSignature(mappings: Mapping[]): string {
  return mappings
    .map((m) =>
      [
        m.id,
        m.active,
        m.source,
        m.axis,
        m.distanceTo ?? "",
        m.midiOutputMode,
        m.midiCC,
        m.midiMin,
        m.midiMax,
        m.smoothing,
        JSON.stringify(m.valueRangeByAxis),
      ].join("\v"),
    )
    .join("\n");
}

function settingsRuntimeSignature(settings: {
  webcamId: string | null;
  midiOutputId: string | null;
  midiChannel: number;
  tracking: { face: boolean; hands: boolean; body: boolean };
  landmarkView: "all" | "mapped";
}): string {
  return [
    settings.webcamId ?? "",
    settings.midiOutputId ?? "",
    settings.midiChannel,
    Number(settings.tracking.face),
    Number(settings.tracking.hands),
    Number(settings.tracking.body),
    settings.landmarkView,
  ].join("|");
}

function Index() {
  const isMobile = useIsMobile();
  const [hydrated, setHydrated] = useState(false);
  const workerMode = hydrated && isWorkerRuntimeMode();
  const { runtimeState, sendCommand, synced, cameraStream } = useRuntimeBridge();
  const [mappings, setMappings] = useState<Mapping[]>(
    () => getHydrationSafeInitialAppState().mappings,
  );
  const mappingsRef = useRef(mappings);
  mappingsRef.current = mappings;
  const mappingsStageSig = mappingsStageSignature(mappings);
  const mappingsRuntimeSig = mappingsRuntimeSignature(mappings);
  const [settings, setSettings] = useState(() => getHydrationSafeInitialAppState().settings);
  const settingsSig = settingsRuntimeSignature(settings);
  const lastSentSettingsSigRef = useRef<string | null>(null);
  const [running, setRunning] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const loadInputRef = useRef<HTMLInputElement | null>(null);

  const [calibOpen, setCalibOpen] = useState(false);
  const [calibCtx, setCalibCtx] = useState<{
    mappingId: string;
    bound: "min" | "max";
    axis: ValueAxis;
    landmark: LandmarkId;
  } | null>(null);

  const updateMapping = useCallback((m: Mapping) => {
    setMappings((prev) => prev.map((x) => (x.id === m.id ? m : x)));
  }, []);

  const deleteMappingById = useCallback((id: string) => {
    setMappings((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const addMapping = useCallback(() => {
    const id = `m${Date.now()}`;
    setMappings((prev) => [
      {
        id,
        name: defaultMappingTitleFromSource("hand.left_index"),
        active: true,
        source: "hand.left_index",
        axis: "x",
        valueRangeByAxis: defaultValueRangeByAxis(),
        midiOutputMode: "cc",
        midiCC: 1,
        midiMin: 0,
        midiMax: 127,
        invertOutput: false,
        smoothing: 30,
      },
      ...prev,
    ]);
  }, []);

  const requestCalibrate = useCallback(
    (mappingId: string, bound: "min" | "max", axis: ValueAxis) => {
      const m = mappingsRef.current.find((x) => x.id === mappingId);
      if (!m) return;
      const lm = axis === "distance" ? (m.distanceTo ?? m.source) : m.source;
      setCalibCtx({ mappingId, bound, axis, landmark: lm });
      setCalibOpen(true);
    },
    [],
  );

  const handleCalibConfirm = useCallback(
    (value: number) => {
      if (!calibCtx) return;
      setMappings((prev) =>
        prev.map((m) => {
          if (m.id !== calibCtx.mappingId) return m;
          return patchMappingAxisRange(m, calibCtx.axis, {
            [calibCtx.bound]: value,
          });
        }),
      );
    },
    [calibCtx],
  );

  const setTracking = useCallback((tracking: { face: boolean; hands: boolean; body: boolean }) => {
    setSettings((prev) => ({ ...prev, tracking }));
  }, []);

  const handleSaveToFile = useCallback(() => {
    const payload = createPersistedAppStatePayload(mappingsRef.current, settings);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `motomi-${timestamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("Project saved to JSON file.");
  }, [settings]);

  const handleLoadFromFile = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const loaded = parsePersistedAppState(text);
      if (!loaded) {
        toast.error("Invalid file format. Choose a Motomi JSON file.");
        return;
      }
      const shouldOverwrite = window.confirm(
        "Load this file and overwrite your current mappings and settings?",
      );
      if (!shouldOverwrite) return;
      setMappings(loaded.mappings);
      setSettings(loaded.settings);
      toast.success("Project loaded from JSON file.");
    } catch {
      toast.error("Unable to read the selected file.");
    }
  }, []);

  useEffect(() => {
    const p = loadPersistedAppState();
    if (p) {
      setMappings(p.mappings);
      setSettings(p.settings);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => savePersistedAppState(mappings, settings), 400);
    return () => clearTimeout(id);
  }, [mappings, settings]);

  useEffect(() => {
    if (runtimeState.webcams.length === 0) return;
    const nextWebcamId = settings.webcamId || runtimeState.webcams[0].id;
    if (settings.webcamId === nextWebcamId) return;
    setSettings((prev) =>
      prev.webcamId === nextWebcamId ? prev : { ...prev, webcamId: nextWebcamId },
    );
  }, [runtimeState.webcams, settings.webcamId]);

  useEffect(() => {
    if (runtimeState.midiOutputs.length === 0) return;
    const iac = runtimeState.midiOutputs.find((d) => isLikelyIacMidiPort(d.label));
    const nextMidiOutputId = settings.midiOutputId || (iac ?? runtimeState.midiOutputs[0]).id;
    if (settings.midiOutputId === nextMidiOutputId) return;
    setSettings((prev) =>
      prev.midiOutputId === nextMidiOutputId ? prev : { ...prev, midiOutputId: nextMidiOutputId },
    );
  }, [runtimeState.midiOutputs, settings.midiOutputId]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      sendMappings(sendCommand, mappingsRef.current);
    }, 80);
    return () => clearTimeout(id);
  }, [mappings, sendCommand]);

  useEffect(() => {
    if (lastSentSettingsSigRef.current === settingsSig) return;
    lastSentSettingsSigRef.current = settingsSig;
    sendSettings(sendCommand, settings);
  }, [sendCommand, settings, settingsSig]);

  useEffect(() => {
    sendCommand({ type: running ? "runtime:start" : "runtime:stop" });
  }, [running, sendCommand]);

  // When the worker first becomes ready, re-broadcast the full current state to
  // fix the race condition where start/settings commands arrived before the
  // engine's command listener was registered.
  useEffect(() => {
    if (!synced) return;
    sendMappings(sendCommand, mappings);
    lastSentSettingsSigRef.current = settingsSig;
    sendSettings(sendCommand, settings);
    sendCommand({ type: running ? "runtime:start" : "runtime:stop" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [synced]);

  const activeGroups = useMemo(
    () =>
      [
        settings.tracking.face && "Face",
        settings.tracking.hands && "Hands",
        settings.tracking.body && "Body",
      ].filter(Boolean) as ("Face" | "Hands" | "Body")[],
    [settings.tracking],
  );

  const { stageHighlights, distanceLinkPairs } = useMemo(() => {
    const list = mappingsRef.current;
    const highlight: LandmarkId[] = [];
    const linkPairs: [LandmarkId, LandmarkId][] = [];
    const seen = new Set<LandmarkId>();
    for (const m of list) {
      if (!m.active) continue;
      if (!seen.has(m.source)) {
        seen.add(m.source);
        highlight.push(m.source);
      }
      if (m.axis === "distance") {
        const d = m.distanceTo ?? m.source;
        if (!seen.has(d)) {
          seen.add(d);
          highlight.push(d);
        }
        linkPairs.push([m.source, d]);
      }
    }
    return { stageHighlights: highlight, distanceLinkPairs: linkPairs };
  }, [mappingsStageSig]);

  const liveRowByMappingId = useMemo(
    () => new Map(runtimeState.liveRows.map((row) => [row.mappingId, row])),
    [runtimeState.liveRows],
  );
  const mappingNamesById = useMemo(
    () => Object.fromEntries(mappings.map((mapping) => [mapping.id, mapping.name])),
    [mappings],
  );
  const mappingActiveById = useMemo(
    () => Object.fromEntries(mappings.map((mapping) => [mapping.id, mapping.active])),
    [mappings],
  );

  const stageBadge = useMemo(() => {
    const mapping = mappingsRef.current.find((m) => m.active);
    if (!mapping) return null;
    const id = mapping.source;
    const lm = LANDMARKS.find((l) => l.id === id);
    if (!lm) return null;
    const point = runtimeState.landmarks[id];
    if (!point) return null;
    const liveRow = liveRowByMappingId.get(mapping.id);
    return {
      x: point.x,
      y: point.y,
      label: lm.label,
      sublabel: `Webcam ${Number(liveRow?.webcamValue ?? 0).toFixed(3)} · ${
        liveRow?.outputMode === "note"
          ? `Note ${Math.round(liveRow?.midiValue ?? 0)}`
          : `MIDI ${Math.round(liveRow?.midiValue ?? 0)}`
      }`,
    };
  }, [mappingsStageSig, runtimeState.landmarks, liveRowByMappingId]);

  const calibrationValue = useMemo(() => {
    if (!calibCtx) return 0;
    const mapping = mappingsRef.current.find((m) => m.id === calibCtx.mappingId);
    if (!mapping) return 0;
    const source = runtimeState.landmarks[mapping.source];
    if (!source) return 0;
    const axis = calibCtx.axis;
    if (axis === "distance") {
      const target = runtimeState.landmarks[mapping.distanceTo ?? mapping.source];
      if (!target) return 0;
      return Math.hypot(source.x - target.x, source.y - target.y);
    }
    if (axis === "x") return 1 - source.x;
    return source.y;
  }, [calibCtx, mappingsRuntimeSig, runtimeState.landmarks]);

  // Keep SSR and initial client render identical to avoid hydration mismatches
  // from interactive Radix components (Select/Collapsible/Tabs) while client
  // state (persistence/runtime bridge) initializes.
  if (!hydrated) return null;

  if (workerMode) return null;

  const settingsPanel = (
    <SettingsPanel
      webcams={runtimeState.webcams}
      selectedWebcamId={settings.webcamId}
      onWebcamChange={(id) => setSettings((prev) => ({ ...prev, webcamId: id }))}
      midiOutputs={runtimeState.midiOutputs}
      selectedMidiOutputId={settings.midiOutputId}
      onMidiOutputChange={(id) => setSettings((prev) => ({ ...prev, midiOutputId: id }))}
      midiChannel={settings.midiChannel}
      onMidiChannelChange={(channel) => setSettings((prev) => ({ ...prev, midiChannel: channel }))}
      tracking={settings.tracking}
      setTracking={setTracking}
      running={running}
      fps={runtimeState.fps}
      latencyMs={runtimeState.latencyMs}
      midiConnected={runtimeState.midiConnected}
    />
  );

  return (
    <main className="flex min-h-svh flex-col bg-background md:h-svh md:max-h-svh md:overflow-hidden">
      {/* Top bar */}
      <header className="z-20 shrink-0 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
              <Activity className="h-4 w-4 text-primary-foreground" />
            </div>
            <div className="flex items-center gap-3">
              <h1 className="text-sm font-semibold tracking-tight text-foreground">Motomi</h1>
              <Button variant="outline" size="sm" className="gap-2" onClick={handleSaveToFile}>
                <Save className="h-3.5 w-3.5" />
                Save
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => loadInputRef.current?.click()}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Load
              </Button>
              <input
                ref={loadInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleLoadFromFile}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="group hidden cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors md:flex"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${running ? "bg-success animate-pulse-dot" : "bg-muted-foreground"}`}
              />
              {running ? (
                <>
                  <span className="group-hover:hidden">{`Streaming · ${Math.round(runtimeState.fps)}fps`}</span>
                  <span className="hidden text-destructive group-hover:inline">Stop streaming</span>
                </>
              ) : (
                <>
                  <span className="group-hover:hidden">Stopped</span>
                  <span className="hidden text-success group-hover:inline">Start streaming</span>
                </>
              )}
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Downloads">
                  <Download className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} className="w-56">
                <DropdownMenuItem asChild>
                  <a
                    href={DOWNLOAD_MAC_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cursor-pointer"
                  >
                    Download MacOS standalone
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a
                    href={DOWNLOAD_WINDOWS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cursor-pointer"
                  >
                    Download Windows standalone
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {isMobile ? (
              <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2">
                    <SettingsIcon className="h-3.5 w-3.5" />
                    Settings
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="top"
                  className="inset-x-0 top-0 h-svh w-svw max-w-none rounded-none border-0 p-4 sm:rounded-none"
                >
                  <div className="border-b border-border pb-3 pr-8">
                    <SheetTitle className="text-base">Settings</SheetTitle>
                  </div>
                  <div className="mt-3 max-h-[calc(100svh-6.5rem)] overflow-y-auto pr-1">
                    {settingsPanel}
                  </div>
                </SheetContent>
              </Sheet>
            ) : (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2">
                    <SettingsIcon className="h-3.5 w-3.5" />
                    Settings
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={8}
                  className="w-[min(92vw,30rem)] max-h-[min(78svh,44rem)] overflow-y-auto p-3 sm:p-4"
                >
                  {settingsPanel}
                </PopoverContent>
              </Popover>
            )}
          </div>
        </div>
      </header>

      {/* Main */}
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-6 py-6 md:min-h-0">
        <div className="grid gap-6 md:min-h-0 md:flex-1 md:overflow-y-auto md:grid-cols-[1fr_420px] md:grid-rows-[minmax(0,1fr)_auto] md:overflow-visible">
          {/* Stage */}
          <div className="order-1 flex min-h-[18rem] flex-col md:col-start-1 md:row-start-1 md:min-h-0">
            <div className="relative flex min-h-0 flex-1 basis-0 flex-col">
              <div className="pointer-events-auto absolute right-3 top-3 z-20">
                <div
                  className="flex items-center gap-2 rounded-full border border-neutral-200/90 bg-white px-2 py-1 shadow-[0_1px_3px_rgba(0,0,0,0.08)] dark:border-zinc-500/25 dark:bg-zinc-900/80 dark:shadow-[0_1px_3px_rgba(0,0,0,0.35)]"
                  role="presentation"
                >
                  <span className="pl-1 font-mono text-[9px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-zinc-300">
                    Landmarks
                  </span>
                  <ToggleGroup
                    type="single"
                    value={settings.landmarkView}
                    onValueChange={(v) => {
                      if (!v) return;
                      setSettings((prev) => ({
                        ...prev,
                        landmarkView: v as typeof prev.landmarkView,
                      }));
                    }}
                    variant="default"
                    size="sm"
                    className="flex w-max max-w-full gap-0 overflow-hidden rounded-full bg-neutral-100/95 p-[3px] dark:bg-zinc-800/95"
                  >
                    <ToggleGroupItem
                      value="all"
                      className="h-6 min-w-[3.15rem] cursor-pointer !rounded-l-full !rounded-r-none border-0 px-2 text-[9px] font-medium !shadow-none !ring-0 !ring-offset-0 whitespace-nowrap leading-tight transition-colors data-[state=off]:text-neutral-500 data-[state=off]:hover:bg-neutral-200/60 data-[state=off]:hover:text-neutral-800 data-[state=on]:z-[1] data-[state=on]:!rounded-l-full data-[state=on]:!rounded-r-none data-[state=on]:bg-white data-[state=on]:font-semibold data-[state=on]:text-neutral-950 data-[state=on]:!ring-1 data-[state=on]:!ring-neutral-400/90 data-[state=on]:[box-shadow:inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(0,0,0,0.12)] dark:data-[state=off]:text-zinc-400 dark:data-[state=off]:hover:bg-zinc-700/70 dark:data-[state=off]:hover:text-zinc-200 dark:data-[state=on]:bg-white dark:data-[state=on]:text-zinc-950 dark:data-[state=on]:!ring-white/35 dark:data-[state=on]:[box-shadow:inset_0_1px_0_rgba(255,255,255,0.25),0_1px_4px_rgba(0,0,0,0.4)]"
                      title="Show every tracked landmark in enabled groups"
                    >
                      All
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="mapped"
                      className="h-6 min-w-[4.25rem] shrink-0 cursor-pointer !rounded-l-none !rounded-r-full border-0 px-2.5 text-[9px] font-medium !shadow-none !ring-0 !ring-offset-0 whitespace-nowrap leading-tight transition-colors data-[state=off]:text-neutral-500 data-[state=off]:hover:bg-neutral-200/60 data-[state=off]:hover:text-neutral-800 data-[state=on]:z-[1] data-[state=on]:!rounded-l-none data-[state=on]:!rounded-r-full data-[state=on]:bg-white data-[state=on]:font-semibold data-[state=on]:text-neutral-950 data-[state=on]:!ring-1 data-[state=on]:!ring-neutral-400/90 data-[state=on]:[box-shadow:inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(0,0,0,0.12)] dark:data-[state=off]:text-zinc-400 dark:data-[state=off]:hover:bg-zinc-700/70 dark:data-[state=off]:hover:text-zinc-200 dark:data-[state=on]:bg-white dark:data-[state=on]:text-zinc-950 dark:data-[state=on]:!ring-white/35 dark:data-[state=on]:[box-shadow:inset_0_1px_0_rgba(255,255,255,0.25),0_1px_4px_rgba(0,0,0,0.4)]"
                      title="Show only landmarks used by active mappings"
                    >
                      Mapped
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
              </div>
              <SkeletonStage
                groups={activeGroups}
                highlight={stageHighlights}
                distanceLinkPairs={distanceLinkPairs}
                badge={stageBadge}
                liveLandmarks={runtimeState.landmarks}
                showWebcam
                webcamId={settings.webcamId}
                externalStream={cameraStream}
                frameWidth={runtimeState.frameWidth}
                frameHeight={runtimeState.frameHeight}
                running={running}
                landmarkView={settings.landmarkView}
                className="min-h-0 w-full max-w-full flex-1 max-h-full"
              />
            </div>
          </div>

          {/* Sidebar */}
          <aside className="order-2 flex min-h-0 flex-col md:col-start-2 md:row-span-2 md:row-start-1 md:h-full md:self-stretch">
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <div className="pr-1">
                <Button
                  onClick={addMapping}
                  className="w-full gap-2 bg-gradient-primary text-primary-foreground hover:opacity-90 shadow-glow"
                >
                  <Plus className="h-4 w-4" />
                  Add mapping
                </Button>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                {mappings.map((m, i) => (
                  <MappingCard
                    key={m.id}
                    mapping={m}
                    index={i}
                    onChange={updateMapping}
                    onDelete={deleteMappingById}
                    onRequestCalibrate={requestCalibrate}
                  />
                ))}
                {mappings.length === 0 && (
                  <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                    No mappings yet. Add one to start translating motion to MIDI.
                  </div>
                )}
              </div>
            </div>
          </aside>

          {/* Live table */}
          <div className="order-3 md:col-start-1 md:row-start-2">
            <LiveValueTable
              rows={runtimeState.liveRows}
              running={running}
              mappingNamesById={mappingNamesById}
              mappingActiveById={mappingActiveById}
            />
          </div>
        </div>
      </div>

      <CalibrationDialog
        open={calibOpen}
        onOpenChange={setCalibOpen}
        landmark={calibCtx?.landmark ?? null}
        calibrationBound={calibCtx?.bound ?? null}
        valueAxis={calibCtx?.axis ?? null}
        liveValue={calibrationValue}
        liveLandmarks={runtimeState.landmarks}
        cameraStream={cameraStream}
        webcamId={settings.webcamId}
        onConfirm={handleCalibConfirm}
      />
    </main>
  );
}
