import type { RuntimeSettings } from "@/lib/runtime-types";

export const DEFAULT_RUNTIME_SETTINGS: RuntimeSettings = {
  webcamId: null,
  midiOutputId: null,
  midiChannel: 1,
  tracking: { face: true, hands: true, body: true },
};

export function isWorkerRuntimeMode() {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("worker") === "1";
}
