import { useState } from "react";
import { LANDMARKS, type Landmark, type LandmarkGroup } from "@/lib/mock-data";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SkeletonStage } from "@/components/SkeletonStage";
import { cn } from "@/lib/utils";
import type { Point2D } from "@/lib/runtime-types";

interface LandmarkPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (landmark: Landmark) => void;
  title?: string;
  liveLandmarks?: Partial<Record<Landmark["id"], Point2D>>;
}

const GROUPS: LandmarkGroup[] = ["Face", "Hands", "Body"];

export function LandmarkPickerDialog({
  open,
  onOpenChange,
  onSelect,
  title,
  liveLandmarks,
}: LandmarkPickerDialogProps) {
  const [hovered, setHovered] = useState<Landmark | null>(null);
  const [selected, setSelected] = useState<Landmark | null>(null);
  const [activeGroups, setActiveGroups] = useState<LandmarkGroup[]>([...GROUPS]);

  const toggleGroup = (g: LandmarkGroup) => {
    setActiveGroups((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  const handleDone = () => {
    if (selected) {
      onSelect(selected);
      onOpenChange(false);
      setSelected(null);
    }
  };

  const visible = LANDMARKS.filter((l) => activeGroups.includes(l.group));
  const byId = new Map(visible.map((l) => [l.id, liveLandmarks?.[l.id] ?? { x: l.x, y: l.y }]));
  const focus = hovered ?? selected;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title ?? "Click on the landmark you want to map"}</DialogTitle>
          <DialogDescription>
            Hover any joint to preview, click to select. Filter by tracking group below.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2">
          {GROUPS.map((g) => (
            <button
              key={g}
              onClick={() => toggleGroup(g)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors",
                activeGroups.includes(g)
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="relative" onMouseLeave={() => setHovered(null)}>
          <SkeletonStage
            groups={activeGroups}
            hoverable
            highlight={selected ? [selected.id] : []}
            onLandmarkClick={(l) => setSelected(l)}
            liveLandmarks={liveLandmarks}
            badge={
              focus
                ? {
                    x: liveLandmarks?.[focus.id]?.x ?? focus.x,
                    y: liveLandmarks?.[focus.id]?.y ?? focus.y,
                    label: focus.label,
                    sublabel: focus.group,
                  }
                : null
            }
          />
          {/* Hover layer (separate to avoid SVG overflow): */}
          <div className="pointer-events-none absolute inset-0">
            <svg
              viewBox="0 0 100 62.5"
              preserveAspectRatio="xMidYMid meet"
              className="h-full w-full"
            >
              {visible.map((l) => (
                <circle
                  key={l.id}
                  cx={(byId.get(l.id)?.x ?? l.x) * 100}
                  cy={(byId.get(l.id)?.y ?? l.y) * 62.5}
                  r="2"
                  className="pointer-events-auto cursor-pointer fill-transparent"
                  onMouseEnter={() => setHovered(l)}
                  onClick={() => setSelected(l)}
                />
              ))}
            </svg>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="font-mono text-xs text-muted-foreground">
            {selected ? (
              <>
                Selected:{" "}
                <span className="text-primary">
                  {selected.group} · {selected.label}
                </span>
              </>
            ) : (
              "No landmark selected"
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="default" disabled={!selected} onClick={handleDone}>
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
