import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SkeletonStage } from "@/components/SkeletonStage";
import { LANDMARKS, landmarkLabel, type LandmarkId, type ValueAxis } from "@/lib/mock-data";
import type { Point2D } from "@/lib/runtime-types";

interface CalibrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  landmark: LandmarkId | null;
  calibrationBound: "min" | "max" | null;
  valueAxis: ValueAxis | null;
  liveValue: number;
  liveLandmarks?: Partial<Record<LandmarkId, Point2D>>;
  cameraStream?: MediaStream | null;
  webcamId?: string | null;
  onConfirm: (value: number) => void;
}

const AXIS_LABEL: Record<ValueAxis, string> = {
  x: "X-axis",
  y: "Y-axis",
  z: "Z-axis",
  distance: "Distance",
};

export function CalibrationDialog({
  open,
  onOpenChange,
  landmark,
  calibrationBound,
  valueAxis,
  liveValue,
  liveLandmarks,
  cameraStream,
  webcamId,
  onConfirm,
}: CalibrationDialogProps) {
  const [countdown, setCountdown] = useState(5);
  const [capturedValue, setCapturedValue] = useState<number | null>(null);
  const [countdownKey, setCountdownKey] = useState(0);
  const liveValueRef = useRef(liveValue);
  liveValueRef.current = liveValue;

  const livePreview = useMemo(() => Number(liveValue.toFixed(3)), [liveValue]);
  const displayValue = capturedValue ?? livePreview;

  const restartCountdown = useCallback(() => {
    setCountdownKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!open) return;
    setCountdown(5);
    setCapturedValue(null);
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
  }, [open, countdownKey]);

  useLayoutEffect(() => {
    if (!open || countdown > 0) return;
    setCapturedValue((prev) => {
      if (prev !== null) return prev;
      return Number(liveValueRef.current.toFixed(3));
    });
  }, [open, countdown]);

  const lm = landmark ? LANDMARKS.find((l) => l.id === landmark) : null;
  const readyToSet = capturedValue !== null;
  const canSet = countdown === 0 && readyToSet;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {calibrationBound && valueAxis
              ? `Calibrating ${calibrationBound === "min" ? "minimum" : "maximum"} · ${AXIS_LABEL[valueAxis]}`
              : "Calibrating value"}
          </DialogTitle>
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
                {readyToSet ? "Value captured" : "Capturing in"}
              </div>
              <div className="mt-1 font-mono text-4xl font-semibold text-foreground">
                {countdown > 0 ? countdown : displayValue.toFixed(2)}
              </div>
              <div className="mt-1 max-w-md text-xs text-muted-foreground">
                {readyToSet ? "Use Set value to apply this reading." : "Hold the pose steady."}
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
            {readyToSet && (
              <Button type="button" variant="outline" onClick={restartCountdown}>
                Restart
              </Button>
            )}
            {canSet && (
              <Button
                onClick={() => {
                  onConfirm(Number(capturedValue!.toFixed(2)));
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
