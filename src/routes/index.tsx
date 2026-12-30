import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Plus,
  Settings2,
  Save,
  FolderOpen,
  Video,
  Maximize,
  Minimize,
  Play,
  Square,
} from "lucide-react";
import motomiLogo from "@/assets/motomi-logo.png";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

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
  const [expandedId, expand] = useState<string | null>(mappings[0]?.id ?? null);
  const [stageOnly, setStageOnly] = useState(false);
  const stageButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!stageOnly) return;
    stageButton.current?.focus();
    const exit = (e: KeyboardEvent) => {
      if (e.key === "Escape") setStageOnly(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [stageOnly]);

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
    expand((open) => (open === id ? null : open));
    setMappings((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const addMapping = useCallback(() => {
    const id = `m${Date.now()}`;
    expand(id);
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
      expand(loaded.mappings[0]?.id ?? null);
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
      expand(p.mappings[0]?.id ?? null);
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
    const list = mappings;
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
  }, [mappings]);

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
    if (!running) return null;
    const mapping =
      mappings.find((m) => m.id === expandedId && m.active) ?? mappings.find((m) => m.active);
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
      label: mapping.name || lm.label,
      sublabel: liveRow
        ? `${liveRow.webcamValue.toFixed(3)} → ${Math.round(liveRow.midiValue)}`
        : undefined,
    };
  }, [mappings, expandedId, running, runtimeState.landmarks, liveRowByMappingId]);

  const calibrationValue = useMemo(() => {
    if (!calibCtx) return 0;
    const mapping = mappings.find((m) => m.id === calibCtx.mappingId);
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
  }, [calibCtx, mappings, runtimeState.landmarks]);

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
    <main className="studio">
      <header hidden={stageOnly} className="border-b">
        <div className="studio-width flex h-[59px] items-center justify-between">
          <div className="flex items-center gap-1 text-muted-foreground">
            <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground sm:mr-5 sm:border-r sm:pr-7">
              <img src={motomiLogo} alt="" className="size-8" draggable={false} />
              Motomi
            </h1>
            <Button
              variant="ghost"
              size="sm"
              title="Save project"
              aria-label="Save project"
              className="px-2"
              onClick={handleSaveToFile}
            >
              <Save />
              <span className="hidden sm:inline">Save</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              title="Load project"
              aria-label="Load project"
              className="px-2"
              onClick={() => loadInputRef.current?.click()}
            >
              <FolderOpen />
              <span className="hidden sm:inline">Load</span>
            </Button>
            <input
              ref={loadInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={handleLoadFromFile}
            />
          </div>
          <div className="flex items-center gap-1 text-muted-foreground sm:gap-4">
            <Button
              variant="ghost"
              size="sm"
              aria-label={running ? "Stop streaming" : "Start streaming"}
              title={running ? "Stop streaming" : "Start streaming"}
              onClick={() => setRunning((r) => !r)}
              className="px-2 text-foreground"
            >
              <span
                className={`size-1.5 rounded-full ${running ? "bg-primary" : "bg-muted-foreground"}`}
              />
              {isMobile ? running ? <Square /> : <Play /> : running ? "Streaming" : "Stopped"}
              {running && (
                <span className="hidden font-mono font-normal text-muted-foreground sm:inline">
                  {Math.round(runtimeState.fps)} fps
                </span>
              )}
            </Button>
            <span className="hidden h-4 border-r sm:block" />
            {isMobile ? (
              <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="sm" aria-label="Settings" className="px-2">
                    <Settings2 />
                    <span className="hidden sm:inline">Settings</span>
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
                  <Button variant="ghost" size="sm" aria-label="Settings" className="px-2">
                    <Settings2 />
                    <span className="hidden sm:inline">Settings</span>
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

      <div className="studio-width workspace">
        <section className={stageOnly ? "camera full-stage" : "camera"} aria-label="Camera">
          <div className="stage-toolbar">
            <span className="flex items-center gap-2 text-xs">
              <Video size={16} />
              Camera
            </span>
            <div className="segments" role="group" aria-label="Landmarks">
              {(["all", "mapped"] as const).map((mode) => (
                <button
                  key={mode}
                  aria-pressed={settings.landmarkView === mode}
                  onClick={() => setSettings((prev) => ({ ...prev, landmarkView: mode }))}
                >
                  {mode === "all" ? "All points" : "Mapped"}
                </button>
              ))}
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
            onLandmarkClick={(lm) => {
              const match = mappings.find(
                (m) =>
                  m.active &&
                  (m.source === lm.id || (m.axis === "distance" && m.distanceTo === lm.id)),
              );
              if (match) {
                expand(match.id);
                setStageOnly(false);
              }
            }}
            className="h-full min-h-0 max-w-full"
          />
          <Button
            ref={stageButton}
            variant="ghost"
            size="icon"
            aria-label={stageOnly ? "Exit full view" : "Full view"}
            onClick={() => setStageOnly((v) => !v)}
            className="absolute right-2 bottom-2 z-10 size-9 bg-black/35 text-white hover:bg-black/70"
          >
            {stageOnly ? <Minimize /> : <Maximize />}
          </Button>
        </section>

        <aside hidden={stageOnly} className="inspector">
          <div className="flex items-center justify-between border-b pb-4">
            <h2 className="flex items-center gap-2.5 font-semibold tracking-tight">
              Mappings
              <span className="font-mono text-xs font-normal text-muted-foreground">
                {mappings.length}
              </span>
            </h2>
            <Button
              variant="secondary"
              size="sm"
              className="gap-1.5 bg-input text-primary shadow-none hover:bg-accent"
              onClick={addMapping}
            >
              <Plus /> Add mapping
            </Button>
          </div>
          <div className="mapping-list">
            {mappings.map((m) => (
              <MappingCard
                key={m.id}
                mapping={m}
                open={m.id === expandedId}
                onExpand={expand}
                onChange={updateMapping}
                onDelete={deleteMappingById}
                onRequestCalibrate={requestCalibrate}
              />
            ))}
            {!mappings.length && (
              <p className="py-6 text-sm text-muted-foreground">
                Add a mapping to translate motion into MIDI.
              </p>
            )}
          </div>
        </aside>

        <section hidden={stageOnly} className="live-values">
          <LiveValueTable
            rows={runtimeState.liveRows}
            running={running}
            mappingNamesById={mappingNamesById}
            mappingActiveById={mappingActiveById}
            onSelect={expand}
          />
        </section>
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
