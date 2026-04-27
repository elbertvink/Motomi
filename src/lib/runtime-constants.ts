import type { RuntimeSettings } from "@/lib/runtime-types";

export const DEFAULT_RUNTIME_SETTINGS: RuntimeSettings = {
  webcamId: null,
  midiOutputId: null,
  midiChannel: 1,
  tracking: { face: true, hands: true, body: true },
  landmarkView: "all",
};

export function isWorkerRuntimeMode() {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("worker") === "1";
}

/** macOS IAC buses usually include "IAC" in the port name (e.g. "IAC Driver Bus 1"). */
export function isLikelyIacMidiPort(label: string): boolean {
  return /\bIAC\b/i.test(label);
}
