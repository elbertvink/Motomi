import { useEffect, useMemo, useRef, useState } from "react";
import { LANDMARKS, SKELETON_BONES, type Landmark, type LandmarkId } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import type { Point2D } from "@/lib/runtime-types";

interface SkeletonStageProps {
  highlight?: LandmarkId[];
  onLandmarkClick?: (l: Landmark) => void;
  showLabels?: boolean;
  hoverable?: boolean;
  badge?: { x: number; y: number; label: string; sublabel?: string } | null;
  overlayText?: React.ReactNode;
  className?: string;
  groups?: ("Face" | "Hands" | "Body")[];
  liveLandmarks?: Partial<Record<LandmarkId, Point2D>>;
  cameraLabel?: string;
  fps?: number;
  running?: boolean;
  webcamId?: string | null;
  frameWidth?: number;
  frameHeight?: number;
  showWebcam?: boolean;
  /** When provided the stage reuses this stream instead of calling getUserMedia again. */
  externalStream?: MediaStream | null;
}

export function SkeletonStage({
  highlight = [],
  onLandmarkClick,
  showLabels = false,
  hoverable = false,
  badge = null,
  overlayText,
  className,
  groups,
  liveLandmarks,
  cameraLabel,
  fps,
  running = true,
  webcamId = null,
  frameWidth = 0,
  frameHeight = 0,
  showWebcam = false,
  externalStream = null,
}: SkeletonStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewOn, setPreviewOn] = useState(false);

  useEffect(() => {
    const videoEl = videoRef.current;

    if (!videoEl || !running || !showWebcam) {
      setPreviewOn(false);
      return;
    }

    // If an external stream is already provided (inline mode: engine runs in same window),
    // attach it directly and skip getUserMedia.
    if (externalStream) {
      videoEl.srcObject = externalStream;
      videoEl
        .play()
        .then(() => {
          setPreviewError(null);
          setPreviewOn(true);
        })
        .catch((err: unknown) => {
          setPreviewError(err instanceof Error ? err.message : "Webcam unavailable");
          setPreviewOn(false);
        });
      return () => {
        videoEl.srcObject = null;
        setPreviewOn(false);
      };
    }

    // Electron mode: engine runs in the hidden worker window so we open our own
    // display stream here.
    let active = true;
    let localStream: MediaStream | null = null;

    const attach = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: webcamId ? { deviceId: { exact: webcamId } } : true,
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStream = stream;
        videoEl.srcObject = stream;
        await videoEl.play();
        setPreviewError(null);
        setPreviewOn(true);
      } catch (error) {
        if (!active) return;
        setPreviewError(error instanceof Error ? error.message : "Webcam unavailable");
        setPreviewOn(false);
      }
    };

    void attach();

    return () => {
      active = false;
      videoEl.srcObject = null;
      localStream?.getTracks().forEach((t) => t.stop());
      setPreviewOn(false);
    };
  }, [running, webcamId, showWebcam, externalStream]);

  const visibleLandmarks = useMemo(
    () => (groups ? LANDMARKS.filter((l) => groups.includes(l.group)) : LANDMARKS),
    [groups],
  );

  // Build map of live positions; mirror x so the overlay matches the mirrored video.
  const byId = useMemo(() => {
    const map = new Map<LandmarkId, Point2D>();
    for (const lm of visibleLandmarks) {
      const pt = liveLandmarks?.[lm.id];
      if (pt) map.set(lm.id, { x: 1 - pt.x, y: pt.y });
    }
    return map;
  }, [liveLandmarks, visibleLandmarks]);

  const trackingCount = byId.size;
  const resolution = frameWidth > 0 && frameHeight > 0 ? `${frameWidth}×${frameHeight}` : "—";

  // SVG viewBox height matches the camera's native aspect ratio so landmarks
  // map 1-to-1 onto the displayed (non-cropped) video pixels.
  const svgAspect =
    frameWidth > 0 && frameHeight > 0
      ? (frameHeight / frameWidth) * 100 // height in the 0..100 unit space
      : 62.5; // fallback 16:10

  const containerStyle =
    frameWidth > 0 && frameHeight > 0 ? { aspectRatio: `${frameWidth}/${frameHeight}` } : undefined;

  // Mirror the badge x as well.
  const mirroredBadge = badge ? { ...badge, x: 1 - badge.x } : null;

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-2xl border border-border-strong bg-gradient-surface scanlines",
        !containerStyle && "aspect-[16/10]",
        "shadow-elegant",
        className,
      )}
      style={containerStyle}
    >
      {showWebcam && (
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          // Mirror so the user sees a natural selfie reflection.
          style={{ transform: "scaleX(-1)" }}
          className={cn(
            "absolute inset-0 h-full w-full object-fill transition-opacity duration-300",
            previewOn && running ? "opacity-100" : "opacity-0",
          )}
        />
      )}

      {/* chrome */}
      <div className="absolute left-4 top-4 z-10 flex items-center gap-2">
        <span
          className={cn(
            "flex h-2 w-2 rounded-full",
            running ? "bg-destructive animate-pulse-dot" : "bg-muted-foreground",
          )}
        />
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {running ? `REC · ${resolution} · ${Math.round(fps ?? 0)}fps` : "Stopped"}
        </span>
      </div>
      <div className="absolute right-4 top-4 z-10 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {cameraLabel || (running ? "Starting camera…" : "No webcam")}
      </div>
      <div className="absolute bottom-3 left-4 z-10 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
        TRACKING · {trackingCount} landmarks
      </div>

      {/* corner brackets */}
      {[
        "left-3 top-3 border-l border-t",
        "right-3 top-3 border-r border-t",
        "left-3 bottom-3 border-l border-b",
        "right-3 bottom-3 border-r border-b",
      ].map((c, i) => (
        <span key={i} className={cn("absolute h-4 w-4 border-primary/60", c)} />
      ))}

      <svg
        viewBox={`0 0 100 ${svgAspect}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 h-full w-full"
      >
        {/* bones */}
        {SKELETON_BONES.map(([a, b], i) => {
          const la = byId.get(a);
          const lb = byId.get(b);
          if (!la || !lb) return null;
          return (
            <line
              key={i}
              x1={la.x * 100}
              y1={la.y * svgAspect}
              x2={lb.x * 100}
              y2={lb.y * svgAspect}
              className="stroke-foreground/35"
              strokeWidth="0.45"
              strokeLinecap="round"
            />
          );
        })}

        {/* landmark dots */}
        {visibleLandmarks.map((l) => {
          const point = byId.get(l.id);
          if (!point) return null;
          const isHighlight = highlight.includes(l.id);
          const cx = point.x * 100;
          const cy = point.y * svgAspect;
          return (
            <g
              key={l.id}
              onClick={() => onLandmarkClick?.(l)}
              className={cn(hoverable && "cursor-pointer")}
            >
              {isHighlight && (
                <circle cx={cx} cy={cy} r="2.2" className="fill-primary/25">
                  <animate
                    attributeName="r"
                    values="2.0;2.9;2.0"
                    dur="1.6s"
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.9;0.45;0.9"
                    dur="1.6s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isHighlight ? 1.1 : 0.85}
                className={cn(
                  "transition-colors",
                  isHighlight ? "fill-primary" : "fill-foreground/70",
                  hoverable && "hover:fill-primary",
                )}
              />
              {showLabels && (
                <text
                  x={cx + 1.5}
                  y={cy - 1}
                  className="fill-muted-foreground font-mono"
                  fontSize="1.6"
                >
                  {l.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {mirroredBadge && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[130%] rounded-md border border-primary/40 bg-background/90 px-2 py-1 font-mono text-[10px] text-primary"
          style={{ left: `${mirroredBadge.x * 100}%`, top: `${mirroredBadge.y * 100}%` }}
        >
          <div className="font-semibold">{mirroredBadge.label}</div>
          {mirroredBadge.sublabel && (
            <div className="text-foreground/70">{mirroredBadge.sublabel}</div>
          )}
        </div>
      )}

      {overlayText && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-center pt-4">
          {overlayText}
        </div>
      )}

      {showWebcam && running && !previewOn && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-background/65 text-sm text-muted-foreground">
          {previewError ? `Webcam error: ${previewError}` : "Starting camera…"}
        </div>
      )}
    </div>
  );
}
