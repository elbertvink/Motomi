import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SkeletonStage } from "@/components/SkeletonStage";
import { LANDMARKS, landmarkLabel, type LandmarkId } from "@/lib/mock-data";
import type { Point2D } from "@/lib/runtime-types";

interface CalibrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  landmark: LandmarkId | null;
  field: "min" | "max" | "minDistance" | "maxDistance" | null;
  liveValue: number;
  liveLandmarks?: Partial<Record<LandmarkId, Point2D>>;
  cameraStream?: MediaStream | null;
  webcamId?: string | null;
  onConfirm: (value: number) => void;
}

const FIELD_LABEL: Record<NonNullable<CalibrationDialogProps["field"]>, string> = {
  min: "minimum",
  max: "maximum",
  minDistance: "minimum distance",
  maxDistance: "maximum distance",
};

export function CalibrationDialog({
  open,
  onOpenChange,
  landmark,
  field,
  liveValue,
  liveLandmarks,
  cameraStream,
  webcamId,
  onConfirm,
}: CalibrationDialogProps) {
  const [countdown, setCountdown] = useState(5);
  const displayValue = useMemo(() => Number(liveValue.toFixed(3)), [liveValue]);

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
    }, 1000);
    return () => clearInterval(id);
  }, [open]);

  const lm = landmark ? LANDMARKS.find((l) => l.id === landmark) : null;
  const canSet = countdown === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Calibrating {field ? FIELD_LABEL[field] : "value"}</DialogTitle>
          <DialogDescription>
            Selected landmark: {landmark ? landmarkLabel(landmark) : "Unknown landmark"}.
          </DialogDescription>
        </DialogHeader>

        <SkeletonStage
          highlight={landmark ? [landmark] : []}
          badge={
            lm
              ? {
                  x: liveLandmarks?.[lm.id]?.x ?? lm.x,
                  y: liveLandmarks?.[lm.id]?.y ?? lm.y,
                  label: lm.label,
                  sublabel: displayValue.toFixed(3),
                }
              : null
          }
          liveLandmarks={liveLandmarks}
          showWebcam
          externalStream={cameraStream}
          webcamId={webcamId}
          overlayText={
            <div className="rounded-lg border border-border bg-background/85 px-4 py-3 text-center shadow-elegant">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
                {canSet ? "Value captured" : "Capturing in"}
              </div>
              <div className="mt-1 font-mono text-4xl font-semibold text-foreground">
                {canSet ? displayValue.toFixed(3) : countdown}
              </div>
              <div className="mt-1 max-w-md text-xs text-muted-foreground">
                {canSet ? "Use Set value to apply this reading." : "Hold the pose steady."}
              </div>
            </div>
          }
        />

        <div className="flex items-center justify-between">
          <div className="font-mono text-xs text-muted-foreground">
            Current reading: <span className="text-primary">{displayValue.toFixed(3)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {canSet && (
              <Button
                onClick={() => {
                  onConfirm(Number(displayValue.toFixed(2)));
                  onOpenChange(false);
                }}
              >
                Set value
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
