import { memo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { RuntimeLiveRow } from "@/lib/runtime-types";
import { cn } from "@/lib/utils";

interface LiveValueTableProps {
  rows: RuntimeLiveRow[];
  running: boolean;
  mappingNamesById: Record<string, string>;
  mappingActiveById: Record<string, boolean>;
}

function liveRowsDataEqual(a: RuntimeLiveRow[], b: RuntimeLiveRow[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.mappingId !== y.mappingId ||
      x.mappingName !== y.mappingName ||
      x.active !== y.active ||
      x.valueType !== y.valueType ||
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

function LiveValueTableInner({
  rows,
  running,
  mappingNamesById,
  mappingActiveById,
}: LiveValueTableProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="shrink-0 rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left transition-opacity hover:opacity-80"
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
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="border-b border-border text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="w-[14ch] min-w-[14ch] px-4 py-2 font-normal whitespace-nowrap">
                  Mapping name
                </th>
                <th className="w-[9ch] min-w-[9ch] px-4 py-2 font-normal whitespace-nowrap max-[1040px]:hidden">
                  Value type
                </th>
                <th className="w-[11ch] min-w-[11ch] px-4 py-2 font-normal whitespace-nowrap">
                  Webcam value
                </th>
                <th className="w-[6ch] min-w-[6ch] px-4 py-2 font-normal whitespace-nowrap max-[1080px]:hidden">
                  Target
                </th>
                <th className="w-[11ch] min-w-[11ch] px-4 py-2 font-normal text-right whitespace-nowrap">
                  MIDI output
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => {
                const isActive = mappingActiveById[v.mappingId] ?? v.active;
                return (
                  <tr
                    key={v.mappingId}
                    className={cn(
                      "border-b border-border/60 last:border-0 transition-colors hover:bg-surface",
                      !isActive && "opacity-30",
                    )}
                  >
                    <td className="max-w-0 px-4 py-2.5 text-foreground whitespace-nowrap">
                      <span
                        className="block truncate"
                        title={displayMappingName(mappingNamesById[v.mappingId], v.mappingName)}
                      >
                        {displayMappingName(mappingNamesById[v.mappingId], v.mappingName)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-muted-foreground whitespace-nowrap max-[1040px]:hidden">
                      {formatValueType(v.valueType)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-muted-foreground whitespace-nowrap">
                      {v.webcamValue.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-muted-foreground whitespace-nowrap max-[1080px]:hidden">
                      {v.outputMode === "note" ? "Note" : `CC ${v.cc}`}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <span className="relative h-1.5 w-[2.1rem] sm:w-12 md:w-[3.6rem] overflow-hidden rounded-full bg-input max-[900px]:hidden">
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
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-5 text-center text-sm text-muted-foreground">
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
  return (
    prev.running === next.running &&
    prev.mappingNamesById === next.mappingNamesById &&
    prev.mappingActiveById === next.mappingActiveById &&
    liveRowsDataEqual(prev.rows, next.rows)
  );
});
LiveValueTableInner.displayName = "LiveValueTable";

function formatValueType(axis: RuntimeLiveRow["valueType"]): string {
  if (axis === "x") return "X-axis";
  if (axis === "y") return "Y-axis";
  return "Distance";
}

function displayMappingName(currentName: string | undefined, runtimeName: string): string {
  const preferred = currentName?.trim();
  if (preferred) return preferred;
  const fallback = runtimeName.trim();
  if (fallback) return fallback;
  return "Unnamed mapping";
}
