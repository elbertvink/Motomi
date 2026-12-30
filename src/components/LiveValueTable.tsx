import { memo, useState } from "react";
import { ChevronDown, ChevronRight, Hand, ScanFace, PersonStanding } from "lucide-react";
import type { RuntimeLiveRow } from "@/lib/runtime-types";
import { cn } from "@/lib/utils";

interface LiveValueTableProps {
  rows: RuntimeLiveRow[];
  onSelect: (id: string) => void;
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
      x.landmark !== y.landmark ||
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
  onSelect,
  running,
  mappingNamesById,
  mappingActiveById,
}: LiveValueTableProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="value-scroll">
      <table className="w-full table-fixed text-left text-xs text-muted-foreground">
        <thead>
          <tr>
            <th>
              <button
                className="flex h-10 w-full cursor-pointer items-center gap-1.5 text-sm font-semibold text-foreground"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                Live values {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            </th>
            <th>Axis</th>
            <th>Webcam</th>
            <th>Target</th>
            <th className="text-right">MIDI output</th>
          </tr>
        </thead>
        {expanded && (
          <tbody>
            {rows.map((v) => {
              const active = mappingActiveById[v.mappingId] ?? v.active;
              const name = displayMappingName(mappingNamesById[v.mappingId], v.mappingName);
              const Icon = v.landmark.startsWith("hand.")
                ? Hand
                : v.landmark.startsWith("face.")
                  ? ScanFace
                  : PersonStanding;
              const sending = running && active;
              return (
                <tr
                  key={v.mappingId}
                  className={cn("border-t hover:bg-input", !active && "opacity-70")}
                >
                  <td>
                    <button
                      className="flex h-11 w-full cursor-pointer items-center gap-2.5 text-[13px] font-medium text-foreground"
                      title={name}
                      onClick={() => onSelect(v.mappingId)}
                    >
                      <Icon className="shrink-0 text-muted-foreground" size={16} />
                      <span className="truncate">{name}</span>
                    </button>
                  </td>
                  <td>{formatValueType(v.valueType)}</td>
                  <td className="font-mono">{sending ? v.webcamValue.toFixed(3) : "–"}</td>
                  <td className="font-mono">{v.outputMode === "note" ? "Note" : `CC ${v.cc}`}</td>
                  <td>
                    <div className="flex items-center justify-end gap-3">
                      <span className="h-1 w-2/3 overflow-hidden rounded-sm bg-border-strong">
                        <span
                          className="block h-full bg-primary"
                          style={{ width: sending ? `${(100 * v.midiValue) / 127}%` : "0%" }}
                        />
                      </span>
                      <span className="w-7 text-right font-mono text-foreground">
                        {sending ? v.midiValue : "–"}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="border-t py-5 text-center">
                  {Object.keys(mappingNamesById).length
                    ? running
                      ? "Waiting for tracking data…"
                      : "Streaming stopped"
                    : "Add a mapping to see live values."}
                </td>
              </tr>
            )}
          </tbody>
        )}
      </table>
    </div>
  );
}

export const LiveValueTable = memo(LiveValueTableInner, (prev, next) => {
  return (
    prev.running === next.running &&
    prev.onSelect === next.onSelect &&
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
