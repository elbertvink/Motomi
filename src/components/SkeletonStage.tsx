import { LANDMARKS, SKELETON_BONES, type Landmark, type LandmarkId } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

interface SkeletonStageProps {
  highlight?: LandmarkId[];
  onLandmarkClick?: (l: Landmark) => void;
  showLabels?: boolean;
  hoverable?: boolean;
  badge?: { x: number; y: number; label: string; sublabel?: string } | null;
  overlayText?: React.ReactNode;
  className?: string;
  groups?: ("Face" | "Hands" | "Body")[];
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
}: SkeletonStageProps) {
  const visibleLandmarks = groups
    ? LANDMARKS.filter((l) => groups.includes(l.group))
    : LANDMARKS;

  const byId = new Map(LANDMARKS.map((l) => [l.id, l]));

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-2xl border border-border-strong bg-gradient-surface scanlines",
        "aspect-[16/10] shadow-elegant",
        className,
      )}
    >
      {/* webcam chrome */}
      <div className="absolute left-4 top-4 z-10 flex items-center gap-2">
        <span className="flex h-2 w-2 rounded-full bg-destructive animate-pulse-dot" />
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          REC · 1280×720 · 60fps
        </span>
      </div>
      <div className="absolute right-4 top-4 z-10 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        HD Pro Webcam C920
      </div>
      <div className="absolute bottom-3 left-4 z-10 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
        TRACKING · {visibleLandmarks.length} landmarks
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

      <svg viewBox="0 0 100 62.5" preserveAspectRatio="xMidYMid meet" className="h-full w-full">
        {/* head */}
        <circle cx="50" cy="22" r="6.5" className="fill-none stroke-foreground/35" strokeWidth="0.4" />

        {/* bones */}
        {SKELETON_BONES.map(([a, b], i) => {
          const la = byId.get(a)!;
          const lb = byId.get(b)!;
          if (groups && (!groups.includes(la.group) || !groups.includes(lb.group))) return null;
          return (
            <line
              key={i}
              x1={la.x * 100}
              y1={la.y * 62.5}
              x2={lb.x * 100}
              y2={lb.y * 62.5}
              className="stroke-foreground/35"
              strokeWidth="0.45"
              strokeLinecap="round"
            />
          );
        })}

        {/* landmarks */}
        {visibleLandmarks.map((l) => {
          const isHighlight = highlight.includes(l.id);
          return (
            <g
              key={l.id}
              onClick={() => onLandmarkClick?.(l)}
              className={cn(hoverable && "cursor-pointer")}
            >
              {isHighlight && (
                <circle
                  cx={l.x * 100}
                  cy={l.y * 62.5}
                  r="2.4"
                  className="fill-primary/25 animate-pulse-dot"
                />
              )}
              <circle
                cx={l.x * 100}
                cy={l.y * 62.5}
                r={isHighlight ? 1.1 : 0.85}
                className={cn(
                  "transition-colors",
                  isHighlight ? "fill-primary" : "fill-foreground/70",
                  hoverable && "hover:fill-primary",
                )}
              />
              {showLabels && (
                <text
                  x={l.x * 100 + 1.5}
                  y={l.y * 62.5 - 1}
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

      {badge && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-primary/40 bg-background/90 px-2 py-1 font-mono text-[10px] text-primary backdrop-blur"
          style={{ left: `${badge.x * 100}%`, top: `${badge.y * 100}%` }}
        >
          <div className="font-semibold">{badge.label}</div>
          {badge.sublabel && <div className="text-foreground/70">{badge.sublabel}</div>}
        </div>
      )}

      {overlayText && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-background/40 backdrop-blur-[2px]">
          {overlayText}
        </div>
      )}
    </div>
  );
}
