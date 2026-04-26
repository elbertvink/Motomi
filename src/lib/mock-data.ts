export type LandmarkId =
  | "face.upper_lip"
  | "face.lower_lip"
  | "face.left_eye"
  | "face.right_eye"
  | "face.nose"
  | "hand.left_index"
  | "hand.right_index"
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
  // Hands
  { id: "hand.left_index", group: "Hands", label: "Left index", x: 0.21, y: 0.5 },
  { id: "hand.right_index", group: "Hands", label: "Right index", x: 0.79, y: 0.5 },
  { id: "hand.left_palm", group: "Hands", label: "Left palm", x: 0.24, y: 0.52 },
  { id: "hand.right_palm", group: "Hands", label: "Right palm", x: 0.76, y: 0.52 },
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
];

export type ValueAxis = "y" | "x" | "distance";

export interface Mapping {
  id: string;
  name: string;
  active: boolean;
  source: LandmarkId;
  /** When axis is "distance", the second landmark to measure to */
  distanceTo?: LandmarkId;
  axis: ValueAxis;
  minValue: number;
  maxValue: number;
  midiCC: number;
  midiMin: number;
  midiMax: number;
  smoothing: number; // 0..100
}

export const INITIAL_MAPPINGS: Mapping[] = [
  {
    id: "m1",
    name: "Mouth Open → Filter",
    active: true,
    source: "face.upper_lip",
    distanceTo: "face.lower_lip",
    axis: "distance",
    minValue: 0.05,
    maxValue: 0.32,
    midiCC: 1,
    midiMin: 0,
    midiMax: 127,
    smoothing: 32,
  },
  {
    id: "m2",
    name: "Right Hand Y → Pitch Bend",
    active: true,
    source: "hand.right_index",
    axis: "y",
    minValue: 0.15,
    maxValue: 0.85,
    midiCC: 7,
    midiMin: 10,
    midiMax: 120,
    smoothing: 58,
  },
  {
    id: "m3",
    name: "Left Wrist X → Pan",
    active: false,
    source: "body.left_wrist",
    axis: "x",
    minValue: 0.1,
    maxValue: 0.9,
    midiCC: 10,
    midiMin: 0,
    midiMax: 127,
    smoothing: 24,
  },
];

export interface LiveValue {
  landmark: LandmarkId;
  webcamValue: number; // 0..1
  midiValue: number; // 0..127
  cc: number;
}

export const LIVE_VALUES: LiveValue[] = [
  { landmark: "face.upper_lip", webcamValue: 0.214, midiValue: 64, cc: 1 },
  { landmark: "hand.right_index", webcamValue: 0.512, midiValue: 89, cc: 7 },
  { landmark: "body.left_wrist", webcamValue: 0.341, midiValue: 42, cc: 10 },
  { landmark: "face.nose", webcamValue: 0.498, midiValue: 71, cc: 11 },
];

export function landmarkLabel(id: LandmarkId): string {
  const l = LANDMARKS.find((x) => x.id === id);
  if (!l) return id;
  return `${l.group} · ${l.label}`;
}
