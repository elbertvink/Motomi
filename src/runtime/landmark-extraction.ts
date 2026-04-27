import type {
  FaceLandmarkerResult,
  HandLandmarkerResult,
  PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";
import type { LandmarkId } from "@/lib/mock-data";
import type { Point2D } from "@/lib/runtime-types";

const FACE_IDX = {
  upperLip: 13,
  lowerLip: 14,
  leftEye: 33,
  rightEye: 263,
  nose: 1,
} as const;

const HAND_IDX = {
  wrist: 0,
  thumbTip: 4,
  indexTip: 8,
  middleTip: 12,
  ringTip: 16,
  pinkyTip: 20,
} as const;

const POSE_IDX = {
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
} as const;

function toPoint(raw: { x: number; y: number; z?: number }): Point2D {
  return { x: raw.x, y: raw.y, z: raw.z ?? 0 };
}

export function extractLandmarks(
  face: FaceLandmarkerResult | null,
  hands: HandLandmarkerResult | null,
  pose: PoseLandmarkerResult | null,
): Partial<Record<LandmarkId, Point2D>> {
  const next: Partial<Record<LandmarkId, Point2D>> = {};

  const faceLm = face?.faceLandmarks?.[0];
  if (faceLm) {
    next["face.upper_lip"] = toPoint(faceLm[FACE_IDX.upperLip]);
    next["face.lower_lip"] = toPoint(faceLm[FACE_IDX.lowerLip]);
    next["face.left_eye"] = toPoint(faceLm[FACE_IDX.leftEye]);
    next["face.right_eye"] = toPoint(faceLm[FACE_IDX.rightEye]);
    next["face.nose"] = toPoint(faceLm[FACE_IDX.nose]);
  }

  if (hands?.landmarks?.length) {
    hands.landmarks.forEach((handLm, index) => {
      const handed = hands.handednesses[index]?.[0]?.categoryName ?? "";
      const isLeft = handed.toLowerCase().includes("left");
      const isRight = handed.toLowerCase().includes("right");
      if (isLeft) {
        next["hand.left_palm"] = toPoint(handLm[HAND_IDX.wrist]);
        next["hand.left_thumb"] = toPoint(handLm[HAND_IDX.thumbTip]);
        next["hand.left_index"] = toPoint(handLm[HAND_IDX.indexTip]);
        next["hand.left_middle"] = toPoint(handLm[HAND_IDX.middleTip]);
        next["hand.left_ring"] = toPoint(handLm[HAND_IDX.ringTip]);
        next["hand.left_pinky"] = toPoint(handLm[HAND_IDX.pinkyTip]);
      }
      if (isRight) {
        next["hand.right_palm"] = toPoint(handLm[HAND_IDX.wrist]);
        next["hand.right_thumb"] = toPoint(handLm[HAND_IDX.thumbTip]);
        next["hand.right_index"] = toPoint(handLm[HAND_IDX.indexTip]);
        next["hand.right_middle"] = toPoint(handLm[HAND_IDX.middleTip]);
        next["hand.right_ring"] = toPoint(handLm[HAND_IDX.ringTip]);
        next["hand.right_pinky"] = toPoint(handLm[HAND_IDX.pinkyTip]);
      }
    });
  }

  const poseLm = pose?.landmarks?.[0];
  if (poseLm) {
    next["body.left_shoulder"] = toPoint(poseLm[POSE_IDX.leftShoulder]);
    next["body.right_shoulder"] = toPoint(poseLm[POSE_IDX.rightShoulder]);
    next["body.left_elbow"] = toPoint(poseLm[POSE_IDX.leftElbow]);
    next["body.right_elbow"] = toPoint(poseLm[POSE_IDX.rightElbow]);
    next["body.left_wrist"] = toPoint(poseLm[POSE_IDX.leftWrist]);
    next["body.right_wrist"] = toPoint(poseLm[POSE_IDX.rightWrist]);
    next["body.left_hip"] = toPoint(poseLm[POSE_IDX.leftHip]);
    next["body.right_hip"] = toPoint(poseLm[POSE_IDX.rightHip]);
    next["body.left_knee"] = toPoint(poseLm[POSE_IDX.leftKnee]);
    next["body.right_knee"] = toPoint(poseLm[POSE_IDX.rightKnee]);
  }

  return next;
}
