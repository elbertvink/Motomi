import { useState } from "react";
import { Crosshair, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LANDMARKS, type Mapping, type ValueAxis, landmarkLabel } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

interface MappingCardProps {
  mapping: Mapping;
  index: number;
  signalLevel?: number;
  onChange: (m: Mapping) => void;
  onDelete: () => void;
  onPickLandmark: (target: "source" | "distanceTo") => void;
  onCalibrate: (field: "min" | "max" | "minDistance" | "maxDistance") => void;
}

const AXES: { value: ValueAxis; label: string }[] = [
  { value: "x", label: "X-axis" },
  { value: "y", label: "Y-axis" },
  { value: "z", label: "Z-axis" },
  { value: "distance", label: "Distance to" },
];

export function MappingCard({
  mapping,
  index,
  signalLevel = 0,
  onChange,
  onDelete,
  onPickLandmark,
  onCalibrate,
}: MappingCardProps) {
  const [hovered, setHovered] = useState(false);
  const isDistance = mapping.axis === "distance";

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "group rounded-xl border bg-card p-4 transition-all",
        mapping.active ? "border-border-strong shadow-elegant" : "border-border opacity-70",
      )}
    >
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            Mapping {String(index + 1).padStart(2, "0")}
          </span>
          <span className="text-sm font-medium text-foreground">{mapping.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "font-mono text-[10px] uppercase tracking-wider",
              mapping.active ? "text-primary" : "text-muted-foreground",
            )}
          >
            {mapping.active ? "Active" : "Off"}
          </span>
          <Switch
            checked={mapping.active}
            onCheckedChange={(v) => onChange({ ...mapping, active: v })}
          />
          <Button
            size="icon"
            variant="ghost"
            onClick={onDelete}
            className={cn(
              "h-7 w-7 text-muted-foreground hover:text-destructive",
              hovered ? "opacity-100" : "opacity-0",
              "transition-opacity",
            )}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* SOURCE */}
      <SectionLabel>Source</SectionLabel>
      <div className="mt-2 flex gap-2">
        <Select
          value={mapping.source}
          onValueChange={(v) => onChange({ ...mapping, source: v as Mapping["source"] })}
        >
          <SelectTrigger className="h-9 flex-1 bg-input">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LANDMARKS.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.group} · {l.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="icon"
          variant="outline"
          onClick={() => onPickLandmark("source")}
          aria-label="Pick from skeleton"
          className="h-9 w-9"
        >
          <Crosshair className="h-4 w-4" />
        </Button>
      </div>

      {/* VALUE */}
      <div className="mt-4">
        <SectionLabel>Value</SectionLabel>
        <div className="mt-2 inline-flex rounded-lg bg-input p-1">
          {AXES.map((a) => (
            <button
              key={a.value}
              onClick={() => onChange({ ...mapping, axis: a.value })}
              className={cn(
                "rounded-md px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition-all",
                mapping.axis === a.value
                  ? "bg-primary text-primary-foreground shadow-glow"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {isDistance && (
        <div className="mt-3 flex gap-2">
          <Select
            value={mapping.distanceTo ?? mapping.source}
            onValueChange={(v) => onChange({ ...mapping, distanceTo: v as Mapping["source"] })}
          >
            <SelectTrigger className="h-9 flex-1 bg-input">
              <SelectValue placeholder="Distance to..." />
            </SelectTrigger>
            <SelectContent>
              {LANDMARKS.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.group} · {l.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="icon"
            variant="outline"
            onClick={() => onPickLandmark("distanceTo")}
            className="h-9 w-9"
          >
            <Crosshair className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* MIN / MAX */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <CalibratedField
          label={isDistance ? "Min dist" : "Min value"}
          value={mapping.minValue}
          onValueChange={(next) => onChange({ ...mapping, minValue: next })}
          onSet={() => onCalibrate(isDistance ? "minDistance" : "min")}
          showSet={!isDistance}
        />
        <CalibratedField
          label={isDistance ? "Max dist" : "Max value"}
          value={mapping.maxValue}
          onValueChange={(next) => onChange({ ...mapping, maxValue: next })}
          onSet={() => onCalibrate(isDistance ? "maxDistance" : "max")}
          showSet={!isDistance}
        />
      </div>

      {/* OUTPUT */}
      <div className="mt-5 rounded-lg border border-border bg-surface p-3">
        <SectionLabel>Output</SectionLabel>
        <div className="mt-2 flex items-center justify-between">
          <span className="font-mono text-xs text-muted-foreground">MIDI CC</span>
          <Select
            value={String(mapping.midiCC)}
            onValueChange={(v) => onChange({ ...mapping, midiCC: Number(v) })}
          >
            <SelectTrigger className="h-8 w-24 bg-input font-mono text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 32 }, (_, i) => i + 1).map((n) => (
                <SelectItem key={n} value={String(n)} className="font-mono">
                  CC {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-4">
          <div className="mb-1 flex justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>Min · Max output</span>
            <span className="text-foreground/80">
              {mapping.midiMin} – {mapping.midiMax}
            </span>
          </div>
          <Slider
            value={[mapping.midiMin, mapping.midiMax]}
            min={0}
            max={127}
            step={1}
            onValueChange={([a, b]) => onChange({ ...mapping, midiMin: a, midiMax: b })}
          />
        </div>

        <div className="mt-4">
          <div className="mb-1 flex justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>Smoothing</span>
            <span className="text-foreground/80">
              {mapping.smoothing < 33 ? "Low" : mapping.smoothing < 66 ? "Mid" : "High"}
            </span>
          </div>
          <Slider
            value={[mapping.smoothing]}
            min={0}
            max={100}
            step={1}
            onValueChange={([v]) => onChange({ ...mapping, smoothing: v })}
          />
        </div>
      </div>

      {/* signal indicator */}
      {mapping.active && (
        <div className="mt-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          <span className="relative flex h-1.5 w-full overflow-hidden rounded-full bg-input">
            <span
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-primary transition-[width]"
              style={{ width: `${Math.max(0, Math.min(100, signalLevel * 100))}%` }}
            />
          </span>
          <span className="text-primary">{landmarkLabel(mapping.source).split(" · ")[1]}</span>
        </div>
      )}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
      {children}
    </div>
  );
}

function CalibratedField({
  label,
  value,
  onValueChange,
  onSet,
  showSet = true,
}: {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  onSet: () => void;
  showSet?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface p-2">
      <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <input
          type="number"
          value={Number.isFinite(value) ? value : 0}
          step={0.01}
          onChange={(event) => {
            const next = Number(event.target.value);
            onValueChange(Number.isFinite(next) ? next : 0);
          }}
          className="h-7 w-24 rounded-md border border-border bg-input px-2 font-mono text-sm font-semibold text-foreground outline-none ring-0 focus:border-primary/60"
        />
        {showSet && (
          <button
            onClick={onSet}
            className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary transition-colors hover:bg-primary/20"
          >
            Set
          </button>
        )}
      </div>
    </div>
  );
}
