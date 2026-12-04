import { Camera, Cable } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { DeviceInfo } from "@/lib/runtime-types";

interface SettingsPanelProps {
  webcams: DeviceInfo[];
  selectedWebcamId: string | null;
  onWebcamChange: (id: string) => void;
  midiOutputs: DeviceInfo[];
  selectedMidiOutputId: string | null;
  onMidiOutputChange: (id: string) => void;
  midiChannel: number;
  onMidiChannelChange: (channel: number) => void;
  tracking: { face: boolean; hands: boolean; body: boolean };
  setTracking: (t: { face: boolean; hands: boolean; body: boolean }) => void;
  running: boolean;
  fps: number;
  latencyMs: number;
  midiConnected: boolean;
}

export function SettingsPanel({
  webcams,
  selectedWebcamId,
  onWebcamChange,
  midiOutputs,
  selectedMidiOutputId,
  onMidiOutputChange,
  midiChannel,
  onMidiChannelChange,
  tracking,
  setTracking,
  running,
  fps,
  latencyMs,
  midiConnected,
}: SettingsPanelProps) {
  const webcamValue = selectedWebcamId ?? undefined;
  const midiValue = selectedMidiOutputId ?? undefined;

  return (
    <div className="space-y-5">
      <Section icon={<Camera className="h-3.5 w-3.5" />} title="Webcam Source">
        {webcams.length > 0 ? (
          <Select value={webcamValue} onValueChange={onWebcamChange}>
            <SelectTrigger className="h-10 bg-input">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {webcams.map((w) => (
                <SelectItem key={w.id} value={w.id}>
                  {w.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <div className="h-10 rounded-md border border-border bg-input px-3 text-sm text-muted-foreground flex items-center">
            No webcam detected
          </div>
        )}
      </Section>

      <Section icon={<Cable className="h-3.5 w-3.5" />} title="MIDI Output Device">
        {midiOutputs.length > 0 ? (
          <div className="space-y-2">
            <Select value={midiValue} onValueChange={onMidiOutputChange}>
              <SelectTrigger className="h-10 bg-input">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {midiOutputs.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Accordion
              type="single"
              collapsible
              className="rounded-md border border-border bg-surface px-3"
            >
              <AccordionItem value="midi-help-windows" className="border-b-0">
                <AccordionTrigger className="py-2 text-xs font-medium hover:no-underline">
                  Windows: create a virtual MIDI port (loopMIDI)
                </AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground">
                  <ol className="list-decimal space-y-1 pl-4">
                    <li>
                      Install{" "}
                      <a
                        href="https://www.tobias-erichsen.de/software/loopmidi.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2"
                      >
                        loopMIDI
                      </a>
                      .
                    </li>
                    <li>Create a new port (e.g. “Motomi”).</li>
                    <li>Select that port here as your MIDI output device.</li>
                  </ol>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="midi-help-macos" className="border-b-0">
                <AccordionTrigger className="py-2 text-xs font-medium hover:no-underline">
                  macOS: enable the IAC Driver (virtual MIDI bus)
                </AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground">
                  <ol className="list-decimal space-y-1 pl-4">
                    <li>Open “Audio MIDI Setup”.</li>
                    <li>Go to Window → “Show MIDI Studio”.</li>
                    <li>Double-click “IAC Driver”.</li>
                    <li>Check “Device is online” (optionally add a port).</li>
                    <li>Select an “IAC Driver” port here as your MIDI output device.</li>
                  </ol>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        ) : (
          <div className="h-10 rounded-md border border-border bg-input px-3 text-sm text-muted-foreground flex items-center">
            No MIDI output detected
          </div>
        )}
      </Section>

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Tracking elements
        </div>
        <div className="mt-3 space-y-3">
          {(["face", "hands", "body"] as const).map((k) => (
            <label
              key={k}
              className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-surface px-3 py-2.5 transition-colors hover:border-border-strong"
            >
              <span className="text-sm capitalize text-foreground">{k}</span>
              <Switch
                checked={tracking[k]}
                onCheckedChange={(v) => setTracking({ ...tracking, [k]: v })}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            MIDI channel
          </div>
          <Select value={String(midiChannel)} onValueChange={(v) => onMidiChannelChange(Number(v))}>
            <SelectTrigger className="h-9 w-24 bg-input font-mono text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 16 }, (_, i) => i + 1).map((n) => (
                <SelectItem key={n} value={String(n)} className="font-mono">
                  Ch {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Status
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span
            className={`h-1.5 w-1.5 rounded-full ${running ? "bg-success animate-pulse-dot" : "bg-muted-foreground"}`}
          />
          <span>
            {running ? "Tracking on" : "Stopped"} · MIDI{" "}
            {midiConnected ? "connected" : "disconnected"} · {Math.round(fps)}fps ·{" "}
            {Math.round(latencyMs)}ms latency
          </span>
        </div>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        {icon}
        {title}
      </div>
      {children}
    </div>
  );
}
