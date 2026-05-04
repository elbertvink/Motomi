import type { MotionMidiBridge } from "@/lib/runtime-types";

declare global {
  interface Window {
    motionMidi?: MotionMidiBridge;
  }
}

export {};
