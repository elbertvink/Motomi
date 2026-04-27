export type LandmarkId =
  | "face.upper_lip"
  | "face.lower_lip"
  | "face.left_eye"
  | "face.right_eye"
  | "face.nose"
  | "hand.left_thumb"
  | "hand.left_index"
  | "hand.left_middle"
  | "hand.left_ring"
  | "hand.left_pinky"
  | "hand.right_thumb"
  | "hand.right_index"
  | "hand.right_middle"
  | "hand.right_ring"
  | "hand.right_pinky"
  | "hand.left_palm"
  | "hand.right_palm"
  | "body.left_shoulder"
  | "body.right_shoulder"
  | "body.left_elbow"
  | "body.right_elbow"
  | "body.left_wrist"
  | "body.right_wrist"
  | "body.left_hip"
  | "body.right_hip"
  | "body.left_knee"
  | "body.right_knee";

export type LandmarkGroup = "Face" | "Hands" | "Body";

export interface Landmark {
  id: LandmarkId;
  group: LandmarkGroup;
  label: string;
  /** Normalized stage coordinates (0..1) for the wireframe skeleton */
  x: number;
  y: number;
}

export const LANDMARKS: Landmark[] = [
  // Face
  { id: "face.upper_lip", group: "Face", label: "Upper lip", x: 0.5, y: 0.255 },
  { id: "face.lower_lip", group: "Face", label: "Lower lip", x: 0.5, y: 0.285 },
  { id: "face.left_eye", group: "Face", label: "Left eye", x: 0.46, y: 0.205 },
  { id: "face.right_eye", group: "Face", label: "Right eye", x: 0.54, y: 0.205 },
  { id: "face.nose", group: "Face", label: "Nose", x: 0.5, y: 0.235 },
  // Hands (palm + all fingertip MediaPipe tips)
  { id: "hand.left_palm", group: "Hands", label: "Left palm", x: 0.24, y: 0.52 },
  { id: "hand.left_thumb", group: "Hands", label: "Left thumb", x: 0.19, y: 0.48 },
  { id: "hand.left_index", group: "Hands", label: "Left index", x: 0.21, y: 0.46 },
  { id: "hand.left_middle", group: "Hands", label: "Left middle", x: 0.225, y: 0.455 },
  { id: "hand.left_ring", group: "Hands", label: "Left ring", x: 0.238, y: 0.465 },
  { id: "hand.left_pinky", group: "Hands", label: "Left pinky", x: 0.248, y: 0.48 },
  { id: "hand.right_palm", group: "Hands", label: "Right palm", x: 0.76, y: 0.52 },
  { id: "hand.right_thumb", group: "Hands", label: "Right thumb", x: 0.81, y: 0.48 },
  { id: "hand.right_index", group: "Hands", label: "Right index", x: 0.79, y: 0.46 },
  { id: "hand.right_middle", group: "Hands", label: "Right middle", x: 0.775, y: 0.455 },
  { id: "hand.right_ring", group: "Hands", label: "Right ring", x: 0.762, y: 0.465 },
  { id: "hand.right_pinky", group: "Hands", label: "Right pinky", x: 0.752, y: 0.48 },
  // Body
  { id: "body.left_shoulder", group: "Body", label: "Left shoulder", x: 0.4, y: 0.36 },
  { id: "body.right_shoulder", group: "Body", label: "Right shoulder", x: 0.6, y: 0.36 },
  { id: "body.left_elbow", group: "Body", label: "Left elbow", x: 0.32, y: 0.46 },
  { id: "body.right_elbow", group: "Body", label: "Right elbow", x: 0.68, y: 0.46 },
  { id: "body.left_wrist", group: "Body", label: "Left wrist", x: 0.27, y: 0.55 },
  { id: "body.right_wrist", group: "Body", label: "Right wrist", x: 0.73, y: 0.55 },
  { id: "body.left_hip", group: "Body", label: "Left hip", x: 0.44, y: 0.62 },
  { id: "body.right_hip", group: "Body", label: "Right hip", x: 0.56, y: 0.62 },
  { id: "body.left_knee", group: "Body", label: "Left knee", x: 0.43, y: 0.78 },
  { id: "body.right_knee", group: "Body", label: "Right knee", x: 0.57, y: 0.78 },
];

export const SKELETON_BONES: [LandmarkId, LandmarkId][] = [
  ["body.left_shoulder", "body.right_shoulder"],
  ["body.left_shoulder", "body.left_elbow"],
  ["body.left_elbow", "body.left_wrist"],
  ["body.right_shoulder", "body.right_elbow"],
  ["body.right_elbow", "body.right_wrist"],
  ["body.left_shoulder", "body.left_hip"],
  ["body.right_shoulder", "body.right_hip"],
  ["body.left_hip", "body.right_hip"],
  ["body.left_hip", "body.left_knee"],
  ["body.right_hip", "body.right_knee"],
  ["hand.left_palm", "hand.left_thumb"],
  ["hand.left_palm", "hand.left_index"],
  ["hand.left_palm", "hand.left_middle"],
  ["hand.left_palm", "hand.left_ring"],
  ["hand.left_palm", "hand.left_pinky"],
  ["hand.right_palm", "hand.right_thumb"],
  ["hand.right_palm", "hand.right_index"],
  ["hand.right_palm", "hand.right_middle"],
  ["hand.right_palm", "hand.right_ring"],
  ["hand.right_palm", "hand.right_pinky"],
];

export type ValueAxis = "x" | "y" | "z" | "distance";

export interface AxisValueRange {
  min: number;
  max: number;
}

const DEFAULT_XYZ: AxisValueRange = { min: 0.2, max: 0.8 };
const DEFAULT_DIST: AxisValueRange = { min: 0.05, max: 0.32 };

/** Min/max input range for each value tab; the active `axis` picks which range drives MIDI. */
export function defaultValueRangeByAxis(
  perAxis?: Partial<Record<ValueAxis, AxisValueRange>>,
): Record<ValueAxis, AxisValueRange> {
  return {
    x: perAxis?.x ? { ...perAxis.x } : { ...DEFAULT_XYZ },
    y: perAxis?.y ? { ...perAxis.y } : { ...DEFAULT_XYZ },
    z: perAxis?.z ? { ...perAxis.z } : { ...DEFAULT_XYZ },
    distance: perAxis?.distance ? { ...perAxis.distance } : { ...DEFAULT_DIST },
  };
}

export function patchMappingAxisRange(
  m: Mapping,
  axis: ValueAxis,
  patch: Partial<AxisValueRange>,
): Mapping {
  const cur = m.valueRangeByAxis[axis];
  return {
    ...m,
    valueRangeByAxis: {
      ...m.valueRangeByAxis,
      [axis]: { ...cur, ...patch },
    },
  };
}

export type MidiOutputMode = "cc" | "note";

export interface Mapping {
  id: string;
  name: string;
  active: boolean;
  source: LandmarkId;
  /** When axis is "distance", the second landmark to measure to */
  distanceTo?: LandmarkId;
  axis: ValueAxis;
  valueRangeByAxis: Record<ValueAxis, AxisValueRange>;
  midiOutputMode: MidiOutputMode;
  midiCC: number;
  midiMin: number;
  midiMax: number;
  smoothing: number; // 0..100
}

/** First-launch default: left index fingertip, X-axis. */
export const DEFAULT_MAPPINGS: Mapping[] = [
  {
    id: "m1",
    name: "Left index",
    active: true,
    source: "hand.left_index",
    axis: "x",
    valueRangeByAxis: defaultValueRangeByAxis({
      x: { min: 0.2, max: 0.8 },
    }),
    midiOutputMode: "cc",
    midiCC: 1,
    midiMin: 0,
    midiMax: 127,
    smoothing: 30,
  },
];

/** @deprecated Use DEFAULT_MAPPINGS */
export const INITIAL_MAPPINGS = DEFAULT_MAPPINGS;

export function landmarkLabel(id: LandmarkId): string {
  const l = LANDMARKS.find((x) => x.id === id);
  if (!l) return id;
  return `${l.group} · ${l.label}`;
}

/** Default mapping display title: the primary source landmark’s short label. */
export function defaultMappingTitleFromSource(source: LandmarkId): string {
  const l = LANDMARKS.find((x) => x.id === source);
  return l?.label ?? source;
}

/** When the source landmark changes, keep a custom `name` unless it still matched the old default. */
export function mappingWithNewSource(m: Mapping, source: LandmarkId): Mapping {
  const oldDefault = defaultMappingTitleFromSource(m.source);
  const nextName =
    m.name === oldDefault || m.name.trim() === "" ? defaultMappingTitleFromSource(source) : m.name;
  return { ...m, source: source as Mapping["source"], name: nextName };
}
