/// <reference lib="webworker" />
/**
 * Each frame is a single transferred ImageBitmap, not a live HTMLVideoElement stream.
 * MediaPipe requires runningMode "IMAGE" + detect(); using VIDEO + detectForVideo() here
 * throws or yields empty results, which made tracking disappear on the main thread.
 */

import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
} from "@mediapipe/tasks-vision";
import type { TrackingSettings } from "@/lib/runtime-types";
import { extractLandmarks } from "@/runtime/landmark-extraction";

/** Pin to installed package so worker WASM matches the bundled tasks-vision API. */
const VISION_WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm";

const SUPPRESSED_VISION_LOG_SNIPPETS = [
  "FaceBlendshapesGraph acceleration to xnnpack by default",
  "GL version:",
  "OpenGL error checking is disabled",
  "Graph successfully started running.",
  "Created TensorFlow Lite XNNPACK delegate for CPU.",
  "inference_feedback_manager.cc:121",
  "landmark_projection_calculator.cc:81",
];

function shouldSuppressVisionConsoleMessage(args: unknown[]): boolean {
  const text = args
    .map((value) => {
      if (typeof value === "string") return value;
      if (value instanceof Error) return value.message;
      return String(value);
    })
    .join(" ");
  return SUPPRESSED_VISION_LOG_SNIPPETS.some((snippet) => text.includes(snippet));
}

async function withSuppressedVisionLogs<T>(run: () => Promise<T>): Promise<T> {
  const originalWarn = console.warn;
  const originalInfo = console.info;
  const originalLog = console.log;
  const forward =
    (original: (...args: unknown[]) => void) =>
    (...args: unknown[]) => {
      if (shouldSuppressVisionConsoleMessage(args)) return;
      original(...args);
    };
  console.warn = forward(originalWarn);
  console.info = forward(originalInfo);
  console.log = forward(originalLog);
  try {
    return await run();
  } finally {
    console.warn = originalWarn;
    console.info = originalInfo;
    console.log = originalLog;
  }
}

type FromMain =
  | { type: "init"; tracking: TrackingSettings }
  | { type: "set-tracking"; tracking: TrackingSettings }
  | { type: "frame"; bitmap: ImageBitmap };

type ToMain =
  | { type: "ready" }
  | { type: "init-error"; message: string }
  | { type: "landmarks"; landmarks: Partial<Record<string, { x: number; y: number; z: number }>> };

let faceLandmarker: FaceLandmarker | null = null;
let handLandmarker: HandLandmarker | null = null;
let poseLandmarker: PoseLandmarker | null = null;
let tracking: TrackingSettings = { face: true, hands: true, body: true };
let modelsReady = false;

function post(d: ToMain) {
  self.postMessage(d);
}

async function ensureDetectors() {
  if (faceLandmarker && handLandmarker && poseLandmarker) return;
  await withSuppressedVisionLogs(async () => {
    const vision = await FilesetResolver.forVisionTasks(VISION_WASM_ROOT);
    if (!faceLandmarker) {
      faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        },
        runningMode: "IMAGE",
        numFaces: 1,
      });
    }
    if (!handLandmarker) {
      handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        },
        runningMode: "IMAGE",
        numHands: 2,
      });
    }
    if (!poseLandmarker) {
      poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
        },
        runningMode: "IMAGE",
        numPoses: 1,
      });
    }
  });
}

self.onmessage = (e: MessageEvent<FromMain>) => {
  const msg = e.data;
  if (msg.type === "init") {
    tracking = msg.tracking;
    modelsReady = false;
    void ensureDetectors()
      .then(() => {
        modelsReady = true;
        post({ type: "ready" });
      })
      .catch((err: unknown) => {
        post({
          type: "init-error",
          message: err instanceof Error ? err.message : "Vision init failed",
        });
      });
    return;
  }
  if (msg.type === "set-tracking") {
    tracking = msg.tracking;
    return;
  }
  if (msg.type === "frame") {
    const { bitmap } = msg;
    if (!modelsReady || !faceLandmarker || !handLandmarker || !poseLandmarker) {
      bitmap.close();
      return;
    }
    try {
      const face = tracking.face ? faceLandmarker.detect(bitmap) : null;
      const hands = tracking.hands ? handLandmarker.detect(bitmap) : null;
      const pose = tracking.body ? poseLandmarker.detect(bitmap) : null;
      const landmarks = extractLandmarks(face, hands, pose);
      post({ type: "landmarks", landmarks });
    } catch {
      post({ type: "landmarks", landmarks: {} });
    } finally {
      bitmap.close();
    }
  }
};
