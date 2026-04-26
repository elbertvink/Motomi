import { useState } from "react";
import { Camera, Cable } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const WEBCAMS = [
  "HD Pro Webcam C920",
  "FaceTime HD Camera",
  "Razer Kiyo Pro",
  "OBS Virtual Camera",
];

const MIDI_DEVICES = [
  "IAC Driver Bus 1",
  "IAC Driver Bus 2",
  "loopMIDI Port",
  "Ableton Live (Internal)",
];

interface SettingsPanelProps {
  tracking: { face: boolean; hands: boolean; body: boolean };
  setTracking: (t: { face: boolean; hands: boolean; body: boolean }) => void;
}

export function SettingsPanel({ tracking, setTracking }: SettingsPanelProps) {
  const [webcam, setWebcam] = useState(WEBCAMS[0]);
  const [midi, setMidi] = useState(MIDI_DEVICES[0]);
  const [channel, setChannel] = useState("1");

  return (
    <div className="space-y-5">
      <Section icon={<Camera className="h-3.5 w-3.5" />} title="Webcam Source">
        <Select value={webcam} onValueChange={setWebcam}>
          <SelectTrigger className="h-10 bg-input">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {WEBCAMS.map((w) => (
              <SelectItem key={w} value={w}>
                {w}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Section>

      <Section icon={<Cable className="h-3.5 w-3.5" />} title="MIDI Output Device">
        <Select value={midi} onValueChange={setMidi}>
          <SelectTrigger className="h-10 bg-input">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MIDI_DEVICES.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
          <Select value={channel} onValueChange={setChannel}>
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
          <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse-dot" />
          <span>Connected · 60fps · 4ms latency</span>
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
