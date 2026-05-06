import { memo, useEffect, useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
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
import {
  LANDMARKS,
  defaultMappingTitleFromSource,
  mappingWithNewSource,
  type Mapping,
  type ValueAxis,
  patchMappingAxisRange,
} from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export interface MappingCardProps {
  mapping: Mapping;
  index: number;
  onChange: (m: Mapping) => void;
  onDelete: (mappingId: string) => void;
  onRequestCalibrate: (mappingId: string, bound: "min" | "max", axis: ValueAxis) => void;
}

const AXES: { value: ValueAxis; label: string }[] = [
  { value: "x", label: "X-axis" },
  { value: "y", label: "Y-axis" },
  { value: "distance", label: "Distance to" },
];

const MIDI_OUTPUT_MODES: { value: Mapping["midiOutputMode"]; label: string }[] = [
  { value: "cc", label: "CC" },
  { value: "note", label: "Note" },
];

function MappingCardInner({
  mapping,
  index,
  onChange,
  onDelete,
  onRequestCalibrate,
}: MappingCardProps) {
  const [hovered, setHovered] = useState(false);
  const [nameDraft, setNameDraft] = useState(mapping.name);
  const isDistance = mapping.axis === "distance";
  const range = mapping.valueRangeByAxis[mapping.axis];

  useEffect(() => {
    setNameDraft(mapping.name);
  }, [mapping.id, mapping.name]);

  const committedName = (source: Mapping["source"] = mapping.source) =>
    nameDraft.trim() || defaultMappingTitleFromSource(source);

  const patch = (partial: Partial<Mapping>) =>
    onChange({
      ...mapping,
      ...partial,
      name: committedName((partial.source ?? mapping.source) as Mapping["source"]),
    });

  return (
    <Collapsible
      defaultOpen
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "group/collapsible rounded-xl border bg-card p-4 transition-all",
        mapping.active ? "border-border-strong shadow-elegant" : "border-border opacity-70",
      )}
    >
      {/* Header */}
      <div className="mb-4 flex items-center justify-between group-data-[state=closed]/collapsible:mb-0">
        <div className="flex min-w-0 flex-1 items-start gap-2 pr-2">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              aria-label="Show or hide mapping details"
              title="Show or hide mapping details"
              className={cn(
                "-m-0.5 -mt-1 inline-flex shrink-0 self-start items-center justify-center rounded-md p-0.5 cursor-pointer",
                "text-muted-foreground outline-none transition-colors hover:bg-muted/80 hover:text-foreground",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
              )}
            >
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200 group-data-[state=closed]/collapsible:-rotate-90" />
            </button>
          </CollapsibleTrigger>
          <div className="min-w-0 flex-1">
            <span className="block shrink-0 font-mono text-[10px] uppercase tracking-[0.18em] leading-none text-muted-foreground">
              Mapping {String(index + 1).padStart(2, "0")}
            </span>
            <input
              type="text"
              aria-label="Mapping name"
              value={nameDraft}
              onChange={(e) => {
                const nextDraft = e.target.value;
                setNameDraft(nextDraft);
                const nextName = nextDraft.trim() || defaultMappingTitleFromSource(mapping.source);
                if (nextName !== mapping.name) onChange({ ...mapping, name: nextName });
              }}
              onBlur={() => {
                const name = committedName();
                setNameDraft(name);
                if (name !== mapping.name) onChange({ ...mapping, name });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              className={cn(
                "mt-0.5 w-full min-w-0 border-b-2 border-transparent bg-transparent px-0.5 text-left text-sm font-bold leading-tight text-foreground outline-none",
                "transition-[border-color] duration-150 placeholder:text-muted-foreground",
                "hover:border-foreground/35 focus:border-primary",
              )}
              placeholder={defaultMappingTitleFromSource(mapping.source)}
            />
          </div>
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
          <Switch checked={mapping.active} onCheckedChange={(v) => patch({ active: v })} />
          <Button
            size="icon"
            variant="ghost"
            onClick={() => onDelete(mapping.id)}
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

      <CollapsibleContent className="overflow-hidden">
        {/* SOURCE */}
        <div className="rounded-lg border border-border bg-surface p-3">
          <SectionLabel>Source</SectionLabel>
          <div className="mt-2">
            <Select
              value={mapping.source}
              onValueChange={(v) => {
                const next = mappingWithNewSource(
                  { ...mapping, name: committedName() },
                  v as Mapping["source"],
                );
                onChange(next);
                setNameDraft(next.name);
              }}
            >
              <SelectTrigger className="h-9 w-full bg-input">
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
          </div>

          <div className="mt-4">
            <SectionLabel>Value</SectionLabel>
            <div className="mt-2 inline-flex rounded-lg bg-input p-1">
              {AXES.map((a) => (
                <button
                  key={a.value}
                  onClick={() => patch({ axis: a.value })}
                  className={cn(
                    "cursor-pointer rounded-md px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition-all",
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
            <div className="mt-3">
              <Select
                value={mapping.distanceTo ?? mapping.source}
                onValueChange={(v) => patch({ distanceTo: v as Mapping["source"] })}
              >
                <SelectTrigger className="h-9 w-full bg-input">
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
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3">
            <CalibratedField
              label={isDistance ? "Min dist" : "Min value"}
              value={range.min}
              onValueChange={(next) =>
                onChange(
                  patchMappingAxisRange({ ...mapping, name: committedName() }, mapping.axis, {
                    min: next,
                  }),
                )
              }
              onSet={() => onRequestCalibrate(mapping.id, "min", mapping.axis)}
              showSet={!isDistance}
            />
            <CalibratedField
              label={isDistance ? "Max dist" : "Max value"}
              value={range.max}
              onValueChange={(next) =>
                onChange(
                  patchMappingAxisRange({ ...mapping, name: committedName() }, mapping.axis, {
                    max: next,
                  }),
                )
              }
              onSet={() => onRequestCalibrate(mapping.id, "max", mapping.axis)}
              showSet={!isDistance}
            />
          </div>
        </div>

        {/* OUTPUT */}
        <div className="mt-5 rounded-lg border border-border bg-surface p-3">
          <SectionLabel>Output</SectionLabel>
          <div className="mt-2 inline-flex rounded-lg bg-input p-1">
            {MIDI_OUTPUT_MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                onClick={() => {
                  if (mode.value === mapping.midiOutputMode) return;
                  if (mode.value === "note") {
                    patch({ midiOutputMode: "note", midiMin: 21, midiMax: 108 });
                  } else {
                    patch({ midiOutputMode: "cc" });
                  }
                }}
                className={cn(
                  "cursor-pointer rounded-md px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition-all",
                  mapping.midiOutputMode === mode.value
                    ? "bg-primary text-primary-foreground shadow-glow"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {mapping.midiOutputMode === "cc" && (
            <div className="mt-3 flex items-center justify-between">
              <span className="font-mono text-xs text-muted-foreground">MIDI CC</span>
              <Select
                value={String(mapping.midiCC)}
                onValueChange={(v) => patch({ midiCC: Number(v) })}
              >
                <SelectTrigger className="h-8 min-w-[4.5rem] bg-input font-mono text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {Array.from({ length: 128 }, (_, n) => n).map((cc) => (
                    <SelectItem key={cc} value={String(cc)} className="font-mono">
                      CC {cc}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <span>
                {mapping.midiOutputMode === "note" ? "Min · Max note" : "Min · Max output"}
              </span>
              <span className="text-foreground/80">
                {mapping.midiMin} – {mapping.midiMax}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Slider
                value={[mapping.midiMin, mapping.midiMax]}
                min={0}
                max={127}
                step={1}
                className="flex-1"
                onValueChange={([a, b]) => {
                  if (a === mapping.midiMin && b === mapping.midiMax) return;
                  patch({ midiMin: a, midiMax: b });
                }}
              />
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Invert
                </span>
                <Switch
                  checked={mapping.invertOutput}
                  onCheckedChange={(v) => patch({ invertOutput: v })}
                  className="scale-90"
                />
              </div>
            </div>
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
              onValueChange={([v]) => {
                if (v === mapping.smoothing) return;
                patch({ smoothing: v });
              }}
            />
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

MappingCardInner.displayName = "MappingCard";
export const MappingCard = memo(MappingCardInner);

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
      {children}
    </div>
  );
}

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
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
          value={round2(Number.isFinite(value) ? value : 0)}
          step={0.01}
          onChange={(event) => {
            const next = Number(event.target.value);
            onValueChange(round2(Number.isFinite(next) ? next : 0));
          }}
          className="h-7 w-24 rounded-md border border-border bg-input px-2 font-mono text-sm font-semibold text-foreground outline-none ring-0 focus:border-primary/60"
        />
        {showSet && (
          <button
            onClick={onSet}
            className="cursor-pointer rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary transition-colors hover:bg-primary/20"
          >
            Set
          </button>
        )}
      </div>
    </div>
  );
}
