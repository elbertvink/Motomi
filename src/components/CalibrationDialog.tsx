import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SkeletonStage } from "@/components/SkeletonStage";
import { LANDMARKS, type LandmarkId } from "@/lib/mock-data";

interface CalibrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  landmark: LandmarkId | null;
  field: "min" | "max" | "minDistance" | "maxDistance" | null;
  onConfirm: (value: number) => void;
}

const FIELD_LABEL: Record<NonNullable<CalibrationDialogProps["field"]>, string> = {
  min: "minimum",
  max: "maximum",
  minDistance: "minimum distance",
  maxDistance: "maximum distance",
};

export function CalibrationDialog({ open, onOpenChange, landmark, field, onConfirm }: CalibrationDialogProps) {
  const [countdown, setCountdown] = useState(5);
  const [liveValue, setLiveValue] = useState(0.42);

  useEffect(() => {
    if (!open) return;
    setCountdown(5);
    const id = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(id);
          return 0;
        }
        return c - 1;
      });
      setLiveValue(0.2 + Math.random() * 0.6);
    }, 1000);
    return () => clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (countdown === 0 && open) {
      const t = setTimeout(() => {
        onConfirm(Number(liveValue.toFixed(2)));
        onOpenChange(false);
      }, 600);
      return () => clearTimeout(t);
    }
  }, [countdown, open, liveValue, onConfirm, onOpenChange]);

  const lm = landmark ? LANDMARKS.find((l) => l.id === landmark) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Calibrating {field ? FIELD_LABEL[field] : "value"}</DialogTitle>
          <DialogDescription>
            Move {lm ? lm.label.toLowerCase() : "the landmark"} to the desired pose.
          </DialogDescription>
        </DialogHeader>

        <SkeletonStage
          highlight={landmark ? [landmark] : []}
          badge={
            lm
              ? { x: lm.x, y: lm.y, label: lm.label, sublabel: liveValue.toFixed(3) }
              : null
          }
          overlayText={
            <div className="text-center">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
                Capturing in
              </div>
              <div className="mt-2 font-mono text-7xl font-semibold text-foreground">
                {countdown > 0 ? countdown : "✓"}
              </div>
              <div className="mt-3 max-w-md text-sm text-muted-foreground">
                Hold the pose. The value will lock in automatically.
              </div>
            </div>
          }
        />

        <div className="flex items-center justify-between">
          <div className="font-mono text-xs text-muted-foreground">
            Current reading: <span className="text-primary">{liveValue.toFixed(3)}</span>
          </div>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
