import type { LandmarkId, Mapping, MidiOutputMode, ValueAxis } from "@/lib/mock-data";

export interface DeviceInfo {
  id: string;
  label: string;
}

export interface TrackingSettings {
  face: boolean;
  hands: boolean;
  body: boolean;
}

export type LandmarkViewMode = "all" | "mapped";

export interface RuntimeSettings {
  webcamId: string | null;
  midiOutputId: string | null;
  midiChannel: number;
  tracking: TrackingSettings;
  /** On the webcam overlay: every landmark in enabled groups, or only landmarks used by active mappings. */
  landmarkView: LandmarkViewMode;
}

export interface Point2D {
  x: number;
  y: number;
  z: number;
}

export interface RuntimeLiveRow {
  mappingId: string;
  mappingName: string;
  active: boolean;
  landmark: LandmarkId;
  valueType: ValueAxis;
  webcamValue: number;
  midiValue: number;
  outputMode: MidiOutputMode;
  cc: number;
}

export interface RuntimeState {
  running: boolean;
  fps: number;
  latencyMs: number;
  webcamLabel: string;
  frameWidth: number;
  frameHeight: number;
  midiConnected: boolean;
  webcams: DeviceInfo[];
  midiOutputs: DeviceInfo[];
  landmarks: Partial<Record<LandmarkId, Point2D>>;
  liveRows: RuntimeLiveRow[];
}

export type RuntimeCommand =
  | { type: "runtime:start" }
  | { type: "runtime:stop" }
  | { type: "runtime:set-mappings"; mappings: Mapping[] }
  | { type: "runtime:set-settings"; settings: RuntimeSettings }
  | { type: "runtime:request-sync" };

export interface MotionMidiBridge {
  isElectron: boolean;
  role: "ui" | "worker";
  sendRuntimeCommand: (command: RuntimeCommand) => void;
  onRuntimeCommand: (listener: (command: RuntimeCommand) => void) => () => void;
  publishRuntimeState: (state: RuntimeState) => void;
  onRuntimeState: (listener: (state: RuntimeState) => void) => () => void;
}
