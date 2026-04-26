import { LIVE_VALUES, landmarkLabel } from "@/lib/mock-data";

export function LiveValueTable() {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Live values
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse-dot" />
          Streaming
        </div>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <th className="px-4 py-2 font-normal">Landmark</th>
            <th className="px-4 py-2 font-normal">Webcam value</th>
            <th className="px-4 py-2 font-normal">CC</th>
            <th className="px-4 py-2 font-normal text-right">MIDI output</th>
          </tr>
        </thead>
        <tbody>
          {LIVE_VALUES.map((v, i) => (
            <tr
              key={i}
              className="border-b border-border/60 last:border-0 transition-colors hover:bg-surface"
            >
              <td className="px-4 py-2.5 text-foreground">{landmarkLabel(v.landmark)}</td>
              <td className="px-4 py-2.5 font-mono text-muted-foreground">
                {v.webcamValue.toFixed(3)}
              </td>
              <td className="px-4 py-2.5 font-mono text-muted-foreground">CC {v.cc}</td>
              <td className="px-4 py-2.5 text-right">
                <div className="inline-flex items-center gap-2">
                  <span className="relative h-1.5 w-24 overflow-hidden rounded-full bg-input">
                    <span
                      className="absolute inset-y-0 left-0 rounded-full bg-gradient-primary"
                      style={{ width: `${(v.midiValue / 127) * 100}%` }}
                    />
                  </span>
                  <span className="font-mono text-foreground w-8 text-right">{v.midiValue}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
