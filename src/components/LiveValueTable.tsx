import { memo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { landmarkLabel } from "@/lib/mock-data";
import type { RuntimeLiveRow } from "@/lib/runtime-types";
import { cn } from "@/lib/utils";

interface LiveValueTableProps {
  rows: RuntimeLiveRow[];
  running: boolean;
}

function liveRowsDataEqual(a: RuntimeLiveRow[], b: RuntimeLiveRow[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.mappingId !== y.mappingId ||
      x.landmark !== y.landmark ||
      x.cc !== y.cc ||
      x.outputMode !== y.outputMode ||
      x.midiValue !== y.midiValue ||
      x.webcamValue !== y.webcamValue
    ) {
      return false;
    }
  }
  return true;
}

function LiveValueTableInner({ rows, running }: LiveValueTableProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="shrink-0 rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2 text-left transition-opacity hover:opacity-80"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Live values
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          <span
            className={`h-1.5 w-1.5 rounded-full ${running ? "bg-primary animate-pulse-dot" : "bg-muted-foreground"}`}
          />
          {running ? "Streaming" : "Stopped"}
        </div>
      </div>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out",
          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2 font-normal">Landmark</th>
                <th className="px-4 py-2 font-normal">Webcam value</th>
                <th className="px-4 py-2 font-normal">Target</th>
                <th className="px-4 py-2 font-normal text-right">MIDI output</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr
                  key={v.mappingId}
                  className="border-b border-border/60 last:border-0 transition-colors hover:bg-surface"
                >
                  <td className="px-4 py-2.5 text-foreground">{landmarkLabel(v.landmark)}</td>
                  <td className="px-4 py-2.5 font-mono text-muted-foreground">
                    {v.webcamValue.toFixed(3)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted-foreground">
                    {v.outputMode === "note" ? "Note" : `CC ${v.cc}`}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <span className="relative h-1.5 w-24 overflow-hidden rounded-full bg-input">
                        <span
                          className="absolute inset-y-0 left-0 rounded-full bg-gradient-primary"
                          style={{
                            width: `${(v.midiValue / 127) * 100}%`,
                          }}
                        />
                      </span>
                      <span className="font-mono text-foreground w-8 text-right">
                        {v.midiValue}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-5 text-center text-sm text-muted-foreground">
                    No mappings yet. Add a mapping to see live values.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export const LiveValueTable = memo(LiveValueTableInner, (prev, next) => {
  return prev.running === next.running && liveRowsDataEqual(prev.rows, next.rows);
});
LiveValueTableInner.displayName = "LiveValueTable";
