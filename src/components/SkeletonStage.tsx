import { memo, useEffect, useMemo, useRef, useState } from "react";
import { LANDMARKS, SKELETON_BONES, type Landmark, type LandmarkId } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import type { LandmarkViewMode, Point2D } from "@/lib/runtime-types";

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
  /** Draw lines between pairs (e.g. source → distanceTo when axis is distance). */
  distanceLinkPairs?: [LandmarkId, LandmarkId][];
  running?: boolean;
  webcamId?: string | null;
  frameWidth?: number;
  frameHeight?: number;
  showWebcam?: boolean;
  /** When provided the stage reuses this stream instead of calling getUserMedia again. */
  externalStream?: MediaStream | null;
  /**
   * "all" shows every landmark in the enabled groups; "mapped" only dots for active mappings
   * (source + distance endpoints).
   */
  landmarkView?: LandmarkViewMode;
}

function SkeletonStageInner({
  highlight = [],
  onLandmarkClick,
  showLabels = false,
  hoverable = false,
  badge = null,
  overlayText,
  className,
  groups,
  liveLandmarks,
  distanceLinkPairs,
  running = true,
  webcamId = null,
  frameWidth = 0,
  frameHeight = 0,
  showWebcam = false,
  externalStream = null,
  landmarkView = "all",
}: SkeletonStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewOn, setPreviewOn] = useState(false);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setContainerSize((prev) => {
        const width = Math.round(rect.width);
        const height = Math.round(rect.height);
        if (prev.width === width && prev.height === height) return prev;
        return { width, height };
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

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

  const baseLandmarks = useMemo(
    () => (groups ? LANDMARKS.filter((l) => groups.includes(l.group)) : LANDMARKS),
    [groups],
  );

  const plottedLandmarks = useMemo(() => {
    const map = new Map<LandmarkId, (typeof LANDMARKS)[number]>();
    const ensure = (id: LandmarkId) => {
      if (map.has(id)) return;
      const def = LANDMARKS.find((l) => l.id === id);
      if (def) map.set(id, def);
    };
    if (landmarkView === "mapped") {
      for (const id of highlight) ensure(id);
      for (const [a, b] of distanceLinkPairs ?? []) {
        ensure(a);
        ensure(b);
      }
      return [...map.values()];
    }
    for (const l of baseLandmarks) map.set(l.id, l);
    for (const id of highlight) ensure(id);
    for (const [a, b] of distanceLinkPairs ?? []) {
      ensure(a);
      ensure(b);
    }
    return [...map.values()];
  }, [landmarkView, baseLandmarks, highlight, distanceLinkPairs]);

  // Build map of live positions; mirror x so the overlay matches the mirrored video.
  const byId = useMemo(() => {
    const map = new Map<LandmarkId, Point2D>();
    for (const lm of plottedLandmarks) {
      const pt = liveLandmarks?.[lm.id];
      if (pt) map.set(lm.id, { ...pt, x: 1 - pt.x });
    }
    return map;
  }, [liveLandmarks, plottedLandmarks]);

  const trackingCount = byId.size;

  // SVG viewBox height matches the camera's native aspect ratio so landmarks
  // map 1-to-1 onto the displayed (non-cropped) video pixels.
  const svgAspect =
    frameWidth > 0 && frameHeight > 0
      ? (frameHeight / frameWidth) * 100 // height in the 0..100 unit space
      : 62.5; // fallback 16:10

  const containerStyle =
    frameWidth > 0 && frameHeight > 0 ? { aspectRatio: `${frameWidth}/${frameHeight}` } : undefined;

  // Mirror the badge x as well.
  const mirroredBadge = useMemo(() => (badge ? { ...badge, x: 1 - badge.x } : null), [badge]);
  const mediaAspect = frameWidth > 0 && frameHeight > 0 ? frameWidth / frameHeight : 16 / 10;
  const badgeStyle = useMemo(() => {
    if (!mirroredBadge) return null;
    const x = Math.max(0, Math.min(1, mirroredBadge.x));
    const y = Math.max(0, Math.min(1, mirroredBadge.y));
    const { width, height } = containerSize;
    if (width <= 0 || height <= 0) {
      return { left: `${x * 100}%`, top: `${y * 100}%` };
    }

    const containerAspect = width / height;
    let drawWidth = width;
    let drawHeight = height;
    let offsetX = 0;
    let offsetY = 0;

    if (containerAspect > mediaAspect) {
      // Pillarbox: media is centered with left/right gutters.
      drawWidth = height * mediaAspect;
      offsetX = (width - drawWidth) / 2;
    } else {
      // Letterbox: media is centered with top/bottom gutters.
      drawHeight = width / mediaAspect;
      offsetY = (height - drawHeight) / 2;
    }

    return {
      left: `${offsetX + x * drawWidth}px`,
      top: `${offsetY + y * drawHeight}px`,
    };
  }, [containerSize, mediaAspect, mirroredBadge]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative w-full overflow-hidden rounded-xl bg-[#0e1011]",
        !containerStyle && "aspect-[16/10]",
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
            "absolute inset-0 h-full w-full object-contain object-center transition-opacity duration-300",
            previewOn && running ? "opacity-100" : "opacity-0",
          )}
        />
      )}

      <div className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-4rem)] flex items-center gap-2 rounded-md bg-black/45 px-2 py-1 text-xs text-white">
        <span
          className={cn(
            "size-1.5 rounded-full",
            trackingCount && running ? "bg-primary" : "bg-muted-foreground",
          )}
        />
        {running && badge && (
          <span className="compact-reading">
            <span className="truncate">{badge.label}</span>
            <span className="shrink-0 font-mono text-[11px]">{badge.sublabel}</span>
          </span>
        )}
        <span className="point-count">{running ? `${trackingCount} landmarks` : "Stopped"}</span>
      </div>
      {!running && (
        <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
          Streaming stopped
        </div>
      )}

      <svg
        viewBox={`0 0 100 ${svgAspect}`}
        preserveAspectRatio="xMidYMid meet"
        className={cn("absolute inset-0 h-full w-full", !running && "hidden")}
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
              className="stroke-white/55"
              vectorEffect="non-scaling-stroke"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          );
        })}

        {(distanceLinkPairs ?? []).map(([a, b], i) => {
          const la = byId.get(a);
          const lb = byId.get(b);
          if (!la || !lb) return null;
          return (
            <line
              key={`dist-${a}-${b}-${i}`}
              x1={la.x * 100}
              y1={la.y * svgAspect}
              x2={lb.x * 100}
              y2={lb.y * svgAspect}
              className="stroke-primary/70"
              strokeWidth="1.5"
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
            />
          );
        })}

        {/* landmark dots */}
        {plottedLandmarks.map((l) => {
          const point = byId.get(l.id);
          if (!point) return null;
          const isHighlight = landmarkView === "mapped" || highlight.includes(l.id);
          const cx = point.x * 100;
          const cy = point.y * svgAspect;
          return (
            <g
              key={l.id}
              onClick={() => onLandmarkClick?.(l)}
              className={cn((hoverable || (isHighlight && onLandmarkClick)) && "cursor-pointer")}
            >
              {isHighlight && (
                <circle
                  cx={cx}
                  cy={cy}
                  r="1.25"
                  className="fill-black/35 stroke-primary"
                  strokeWidth="1.4"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isHighlight ? 0.55 : 0.32}
                className={cn(
                  isHighlight ? "fill-primary" : "fill-white",
                  hoverable && "hover:fill-primary",
                )}
              />
              {(isHighlight || hoverable) && onLandmarkClick && (
                <circle cx={cx} cy={cy} r="1.7" fill="transparent" />
              )}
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

      {running && mirroredBadge && (
        <div
          className={cn("point-label", mirroredBadge.x > 0.5 && "point-left")}
          style={{
            left: badgeStyle?.left,
            top: `clamp(70px, ${badgeStyle?.top ?? "50%"}, calc(100% - 66px))`,
          }}
        >
          <div className="min-w-0 rounded-md bg-black/80 px-2.5 py-1.5 text-xs text-primary">
            <div className="truncate font-semibold">{mirroredBadge.label}</div>
            {mirroredBadge.sublabel && (
              <div className="mt-0.5 font-mono text-[11px] text-white">
                {mirroredBadge.sublabel}
              </div>
            )}
          </div>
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

SkeletonStageInner.displayName = "SkeletonStage";
export const SkeletonStage = memo(SkeletonStageInner);
