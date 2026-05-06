import type { MotomiBridge } from "@/lib/runtime-types";

declare global {
  interface Window {
    motomi?: MotomiBridge;
  }
}

export {};
