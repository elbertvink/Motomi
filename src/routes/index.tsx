import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Activity, SlidersHorizontal, Settings as SettingsIcon, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { SkeletonStage } from "@/components/SkeletonStage";
import { MappingCard } from "@/components/MappingCard";
import { SettingsPanel } from "@/components/SettingsPanel";
import { LiveValueTable } from "@/components/LiveValueTable";
import { LandmarkPickerDialog } from "@/components/LandmarkPickerDialog";
import { CalibrationDialog } from "@/components/CalibrationDialog";
import {
  INITIAL_MAPPINGS,
  LANDMARKS,
  type Mapping,
  type LandmarkId,
  type Landmark,
} from "@/lib/mock-data";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const [mappings, setMappings] = useState<Mapping[]>(INITIAL_MAPPINGS);
  const [tracking, setTracking] = useState({ face: true, hands: true, body: true });
  const [running, setRunning] = useState(true);

  // dialog state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<{
    mappingId: string;
    field: "source" | "distanceTo";
  } | null>(null);

  const [calibOpen, setCalibOpen] = useState(false);
  const [calibCtx, setCalibCtx] = useState<{
    mappingId: string;
    field: "min" | "max" | "minDistance" | "maxDistance";
    landmark: LandmarkId;
  } | null>(null);

  const updateMapping = (m: Mapping) =>
    setMappings((prev) => prev.map((x) => (x.id === m.id ? m : x)));

  const deleteMapping = (id: string) =>
    setMappings((prev) => prev.filter((x) => x.id !== id));

  const addMapping = () => {
    const id = `m${Date.now()}`;
    setMappings((prev) => [
      ...prev,
      {
        id,
        name: `New mapping ${prev.length + 1}`,
        active: true,
        source: "hand.right_index",
        axis: "y",
        minValue: 0.2,
        maxValue: 0.8,
        midiCC: 1,
        midiMin: 0,
        midiMax: 127,
        smoothing: 30,
      },
    ]);
  };

  const openPicker = (mappingId: string, field: "source" | "distanceTo") => {
    setPickerTarget({ mappingId, field });
    setPickerOpen(true);
  };

  const handlePick = (l: Landmark) => {
    if (!pickerTarget) return;
    setMappings((prev) =>
      prev.map((m) =>
        m.id === pickerTarget.mappingId ? { ...m, [pickerTarget.field]: l.id } : m,
      ),
    );
  };

  const openCalib = (
    mappingId: string,
    field: "min" | "max" | "minDistance" | "maxDistance",
  ) => {
    const m = mappings.find((x) => x.id === mappingId);
    if (!m) return;
    const lm =
      field === "minDistance" || field === "maxDistance"
        ? m.distanceTo ?? m.source
        : m.source;
    setCalibCtx({ mappingId, field, landmark: lm });
    setCalibOpen(true);
  };

  const handleCalibConfirm = (value: number) => {
    if (!calibCtx) return;
    setMappings((prev) =>
      prev.map((m) => {
        if (m.id !== calibCtx.mappingId) return m;
        if (calibCtx.field === "min" || calibCtx.field === "minDistance") {
          return { ...m, minValue: value };
        }
        return { ...m, maxValue: value };
      }),
    );
  };

  const activeGroups = (
    [
      tracking.face && "Face",
      tracking.hands && "Hands",
      tracking.body && "Body",
    ].filter(Boolean) as ("Face" | "Hands" | "Body")[]
  );

  const highlightedSources = mappings.filter((m) => m.active).map((m) => m.source);

  return (
    <main className="min-h-screen bg-background">
      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
              <Activity className="h-4 w-4 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-foreground">
                Motion <span className="text-primary">→</span> MIDI
              </h1>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Webcam · Body tracking · MIDI bridge
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <span className={`h-1.5 w-1.5 rounded-full ${running ? "bg-success animate-pulse-dot" : "bg-muted-foreground"}`} />
              {running ? "Streaming · 60fps" : "Stopped"}
            </div>
            <Button
              variant={running ? "outline" : "default"}
              size="sm"
              onClick={() => setRunning((r) => !r)}
              className="gap-2"
            >
              {running ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? "Stop" : "Start"}
            </Button>
          </div>
        </div>
      </header>

      {/* Main */}
      <div className="mx-auto max-w-[1600px] px-6 py-6">
        <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
          {/* Left: stage + table */}
          <div className="space-y-5">
            <SkeletonStage
              groups={activeGroups}
              highlight={highlightedSources}
              badge={
                highlightedSources.length > 0
                  ? (() => {
                      const id = highlightedSources[0];
                      const lm =
                        require("@/lib/mock-data").LANDMARKS.find(
                          (l: Landmark) => l.id === id,
                        );
                      return lm
                        ? {
                            x: lm.x,
                            y: lm.y,
                            label: lm.label,
                            sublabel: "CC " + (mappings.find((m) => m.source === id)?.midiCC ?? 1),
                          }
                        : null;
                    })()
                  : null
              }
            />
            <LiveValueTable />
          </div>

          {/* Right: tabs */}
          <aside className="lg:sticky lg:top-[72px] lg:self-start">
            <Tabs defaultValue="mappings" className="w-full">
              <TabsList className="grid w-full grid-cols-2 bg-card">
                <TabsTrigger value="mappings" className="gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Mappings
                </TabsTrigger>
                <TabsTrigger value="settings" className="gap-2">
                  <SettingsIcon className="h-3.5 w-3.5" />
                  Settings
                </TabsTrigger>
              </TabsList>

              <TabsContent value="mappings" className="mt-4 space-y-3">
                <Button
                  onClick={addMapping}
                  className="w-full gap-2 bg-gradient-primary text-primary-foreground hover:opacity-90 shadow-glow"
                >
                  <Plus className="h-4 w-4" />
                  Add mapping
                </Button>

                <div className="max-h-[calc(100vh-220px)] space-y-3 overflow-y-auto pr-1">
                  {mappings.map((m, i) => (
                    <MappingCard
                      key={m.id}
                      mapping={m}
                      index={i}
                      onChange={updateMapping}
                      onDelete={() => deleteMapping(m.id)}
                      onPickLandmark={(field) => openPicker(m.id, field)}
                      onCalibrate={(field) => openCalib(m.id, field)}
                    />
                  ))}
                  {mappings.length === 0 && (
                    <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                      No mappings yet. Add one to start translating motion to MIDI.
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="settings" className="mt-4">
                <SettingsPanel tracking={tracking} setTracking={setTracking} />
              </TabsContent>
            </Tabs>
          </aside>
        </div>
      </div>

      <LandmarkPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={handlePick}
      />
      <CalibrationDialog
        open={calibOpen}
        onOpenChange={setCalibOpen}
        landmark={calibCtx?.landmark ?? null}
        field={calibCtx?.field ?? null}
        onConfirm={handleCalibConfirm}
      />
    </main>
  );
}
