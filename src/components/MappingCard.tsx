import { memo, useEffect, useRef, useState } from "react";
import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  LANDMARKS,
  defaultMappingTitleFromSource,
  mappingWithNewSource,
  patchMappingAxisRange,
  type Mapping,
  type ValueAxis,
  type LandmarkId,
} from "@/lib/mock-data";

const selectStyle =
  "h-[38px] min-w-0 flex-1 border-none bg-input px-2.5 py-0 text-xs shadow-none hover:bg-accent md:h-8";
export interface MappingCardProps {
  mapping: Mapping;
  open: boolean;
  onExpand: (id: string | null) => void;
  onChange: (m: Mapping) => void;
  onDelete: (id: string) => void;
  onRequestCalibrate: (id: string, bound: "min" | "max", axis: ValueAxis) => void;
}

function MappingCardInner({
  mapping: m,
  open,
  onExpand,
  onChange,
  onDelete,
  onRequestCalibrate,
}: MappingCardProps) {
  const [renaming, rename] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const distance = m.axis === "distance";
  const range = m.valueRangeByAxis[m.axis];
  const patch = (change: Partial<Mapping>) => onChange({ ...m, ...change });

  useEffect(() => {
    if (!open) {
      rename(false);
      return;
    }
    // Keep the new editor in view when the previous one folds away.
    const frame = requestAnimationFrame(() => {
      const el = row.current;
      if (!el || !el.parentElement) return;
      const list = el.parentElement;
      if (list.scrollHeight > list.clientHeight) {
        const offset = el.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (offset < 0 || offset + el.clientHeight > list.clientHeight) list.scrollTop += offset;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <Collapsible
      ref={row}
      open={open}
      onOpenChange={(v) => onExpand(v ? m.id : null)}
      className="mapping border-b"
    >
      <div className="mapping-heading flex items-center gap-3">
        {renaming ? (
          <input
            autoFocus
            aria-label="Mapping name"
            className="h-8 min-w-0 flex-1 rounded-md bg-input px-2 text-sm"
            defaultValue={m.name}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => {
              patch({ name: e.target.value.trim() || defaultMappingTitleFromSource(m.source) });
              rename(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.currentTarget.value = m.name;
                e.currentTarget.blur();
              }
            }}
          />
        ) : (
          <CollapsibleTrigger
            title={m.name}
            className="flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md text-left text-sm font-semibold hover:bg-input"
          >
            <ChevronDown
              size={16}
              className={
                open ? "shrink-0 text-primary" : "shrink-0 -rotate-90 text-muted-foreground"
              }
            />
            <span className={m.active ? "truncate" : "truncate text-muted-foreground"}>
              {m.name}
            </span>
            {!open && (
              <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">
                {m.midiOutputMode === "note" ? "Note" : `CC ${m.midiCC}`}
              </span>
            )}
          </CollapsibleTrigger>
        )}
        {open && !renaming && (
          <div className="flex text-muted-foreground">
            <Button
              variant="ghost"
              size="icon"
              className="size-8 [&_svg]:size-3.5"
              title="Rename mapping"
              aria-label="Rename mapping"
              onClick={() => rename(true)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 hover:text-destructive [&_svg]:size-3.5"
              title="Delete mapping"
              aria-label="Delete mapping"
              onClick={() => onDelete(m.id)}
            >
              <Trash2 />
            </Button>
          </div>
        )}
        <Switch
          aria-label={`Enable ${m.name}`}
          checked={m.active}
          onCheckedChange={(active) => patch({ active })}
        />
      </div>
      <CollapsibleContent>
        <fieldset className="mapping-fields">
          <h3>Input</h3>
          <div>
            <span>Source</span>
            <PointSelect
              label="Source"
              value={m.source}
              set={(source) => onChange(mappingWithNewSource(m, source))}
            />
          </div>
          <div>
            <span>Axis</span>
            <div className="segments" role="group" aria-label="Axis">
              {(["x", "y", "distance"] as const).map((axis) => (
                <button key={axis} aria-pressed={axis === m.axis} onClick={() => patch({ axis })}>
                  {axis === "distance" ? "Distance" : axis.toUpperCase() + "-axis"}
                </button>
              ))}
            </div>
          </div>
          {distance && (
            <div>
              <span>To</span>
              <PointSelect
                label="Distance to"
                value={m.distanceTo ?? m.source}
                set={(distanceTo) => patch({ distanceTo })}
              />
            </div>
          )}
          <div>
            <span>Range</span>
            {(["min", "max"] as const).map((bound) => (
              <NumericField
                key={m.axis + bound}
                label={"Input " + bound}
                value={range[bound]}
                onCommit={(v) => onChange(patchMappingAxisRange(m, m.axis, { [bound]: v }))}
                calibrate={distance ? undefined : () => onRequestCalibrate(m.id, bound, m.axis)}
              />
            ))}
          </div>
        </fieldset>
        <fieldset className="mapping-fields">
          <h3>MIDI output</h3>
          <div>
            <span>Type</span>
            <div className="segments" role="group" aria-label="Output type">
              <button
                aria-pressed={m.midiOutputMode === "cc"}
                onClick={() => patch({ midiOutputMode: "cc" })}
              >
                CC
              </button>
              <button
                aria-pressed={m.midiOutputMode === "note"}
                onClick={() => {
                  if (m.midiOutputMode !== "note")
                    patch({ midiOutputMode: "note", midiMin: 21, midiMax: 108 });
                }}
              >
                Note
              </button>
            </div>
            {m.midiOutputMode === "cc" && (
              <Select value={String(m.midiCC)} onValueChange={(v) => patch({ midiCC: Number(v) })}>
                <SelectTrigger className={selectStyle} aria-label="MIDI CC">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {Array.from({ length: 128 }, (_, cc) => (
                    <SelectItem key={cc} value={String(cc)} className="font-mono text-xs">
                      CC {cc}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div>
            <span>Range</span>
            <NumericField
              midi
              label="MIDI minimum"
              value={m.midiMin}
              onCommit={(midiMin) => patch({ midiMin: Math.min(midiMin, m.midiMax) })}
            />
            <NumericField
              midi
              label="MIDI maximum"
              value={m.midiMax}
              onCommit={(midiMax) => patch({ midiMax: Math.max(midiMax, m.midiMin) })}
            />
          </div>
          <div>
            <span>Invert</span>
            <Switch
              aria-label="Invert output"
              checked={m.invertOutput}
              onCheckedChange={(invertOutput) => patch({ invertOutput })}
            />
          </div>
        </fieldset>
        <div className="smoothing border-t">
          <label className="flex justify-between font-semibold">
            Smoothing
            <span className="font-mono text-xs font-normal">{m.smoothing}%</span>
            <input
              type="range"
              min="0"
              max="100"
              value={m.smoothing}
              aria-label="Smoothing"
              style={{ backgroundSize: m.smoothing + "% 3px, 100% 3px" }}
              onChange={(e) => patch({ smoothing: e.target.valueAsNumber })}
            />
          </label>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Off</span>
            <span>High</span>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
export const MappingCard = memo(MappingCardInner);

function PointSelect({
  value,
  set,
  label,
}: {
  value: LandmarkId;
  set: (id: LandmarkId) => void;
  label: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => set(v as LandmarkId)}>
      <SelectTrigger className={selectStyle} aria-label={label}>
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
  );
}

function NumericField({
  label,
  value,
  onCommit,
  calibrate,
  midi = false,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
  calibrate?: () => void;
  midi?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const formatted = value.toFixed(midi ? 0 : 2);
  return (
    <div className="numeric">
      <input
        aria-label={label}
        type="number"
        step={midi ? 1 : 0.01}
        min={midi ? 0 : undefined}
        max={midi ? 127 : undefined}
        value={draft ?? formatted}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => {
          const v = e.currentTarget.valueAsNumber;
          if (draft !== null && Number.isFinite(v))
            onCommit(midi ? Math.max(0, Math.min(127, Math.round(v))) : Number(v.toFixed(2)));
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.value = formatted;
          if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
        }}
      />
      {calibrate && (
        <button aria-label={"Calibrate " + label} onClick={calibrate}>
          Set
        </button>
      )}
    </div>
  );
}
