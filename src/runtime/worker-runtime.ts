import { useEffect } from "react";
import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
  type FaceLandmarkerResult,
  type HandLandmarkerResult,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";
import { type LandmarkId, type Mapping } from "@/lib/mock-data";
import { DEFAULT_RUNTIME_SETTINGS, isWorkerRuntimeMode } from "@/lib/runtime-constants";
import type {
  DeviceInfo,
  Point2D,
  RuntimeCommand,
  RuntimeLiveRow,
  RuntimeSettings,
  RuntimeState,
} from "@/lib/runtime-types";

const FACE_IDX = {
  upperLip: 13,
  lowerLip: 14,
  leftEye: 33,
  rightEye: 263,
  nose: 1,
} as const;

const HAND_IDX = { wrist: 0, indexTip: 8 } as const;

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

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function normalize(value: number, min: number, max: number) {
  if (Math.abs(max - min) < 1e-6) return 0;
  return clamp((value - min) / (max - min), 0, 1);
}

function scale(value: number, outMin: number, outMax: number) {
  return outMin + value * (outMax - outMin);
}

export class WorkerRuntimeEngine {
  private settings: RuntimeSettings = DEFAULT_RUNTIME_SETTINGS;
  private mappings: Mapping[] = [];
  private running = false;
  private startedAt = 0;
  private frameCount = 0;
  private lastStateEmit = 0;
  private raf = 0;
  private video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private midiAccess: MIDIAccess | null = null;
  private midiOutputId: string | null = null;
  private midiOutputs: DeviceInfo[] = [];
  private webcams: DeviceInfo[] = [];
  private smoothed = new Map<string, number>();
  private lastSent = new Map<string, number>();
  private landmarks: Partial<Record<LandmarkId, Point2D>> = {};
  private liveRows: RuntimeLiveRow[] = [];
  private faceLandmarker: FaceLandmarker | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private poseLandmarker: PoseLandmarker | null = null;
  private lastLatencyMs = 0;
  private streamListeners = new Set<(stream: MediaStream | null) => void>();

  onStreamChange(listener: (stream: MediaStream | null) => void) {
    this.streamListeners.add(listener);
    return () => this.streamListeners.delete(listener);
  }

  constructor(private bridge: NonNullable<Window["motionMidi"]>) {
    this.video = document.createElement("video");
    this.video.autoplay = true;
    this.video.muted = true;
    this.video.playsInline = true;
  }

  async init() {
    this.bridge.onRuntimeCommand((cmd) => {
      void this.handleCommand(cmd);
    });
    await this.initMidi();
    await this.refreshWebcams();
    this.emitState(true);
  }

  async dispose() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.stopCamera();
  }

  private async handleCommand(command: RuntimeCommand) {
    switch (command.type) {
      case "runtime:start":
        await this.start();
        break;
      case "runtime:stop":
        this.stop();
        break;
      case "runtime:set-mappings":
        this.mappings = command.mappings;
        break;
      case "runtime:set-settings":
        await this.applySettings(command.settings);
        break;
      case "runtime:request-sync":
        this.emitState(true);
        break;
      default:
        break;
    }
  }

  private async applySettings(settings: RuntimeSettings) {
    const previousWebcam = this.settings.webcamId;
    this.settings = settings;
    this.midiOutputId = settings.midiOutputId;
    if (this.running && previousWebcam !== settings.webcamId) {
      await this.startCamera();
    }
    this.emitState(true);
  }

  private async start() {
    if (this.running) return;
    this.running = true;
    this.frameCount = 0;
    this.startedAt = performance.now();
    await this.ensureDetectors();
    await this.startCamera();
    this.loop();
  }

  private stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.stopCamera();
    this.landmarks = {};
    this.liveRows = [];
    this.emitState(true);
  }

  private async ensureDetectors() {
    if (this.faceLandmarker && this.handLandmarker && this.poseLandmarker) return;
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm",
    );
    if (!this.faceLandmarker) {
      this.faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        },
        runningMode: "VIDEO",
        numFaces: 1,
      });
    }
    if (!this.handLandmarker) {
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        },
        runningMode: "VIDEO",
        numHands: 2,
      });
    }
    if (!this.poseLandmarker) {
      this.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
        },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    }
  }

  private async refreshWebcams() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    this.webcams = devices
      .filter((d) => d.kind === "videoinput")
      .map((d, i) => ({ id: d.deviceId, label: d.label || `Webcam ${i + 1}` }));
  }

  private async startCamera() {
    this.stopCamera();
    const constraints: MediaStreamConstraints = {
      video: {
        deviceId: this.settings.webcamId ? { exact: this.settings.webcamId } : undefined,
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    };
    this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    this.video.srcObject = this.stream;
    await this.video.play();
    await this.refreshWebcams();
    this.streamListeners.forEach((l) => l(this.stream));
  }

  private stopCamera() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.streamListeners.forEach((l) => l(null));
  }

  private async initMidi() {
    if (!navigator.requestMIDIAccess) return;
    this.midiAccess = await navigator.requestMIDIAccess();
    this.midiAccess.onstatechange = () => this.refreshMidiOutputs();
    this.refreshMidiOutputs();
  }

  private refreshMidiOutputs() {
    if (!this.midiAccess) {
      this.midiOutputs = [];
      return;
    }
    this.midiOutputs = Array.from(this.midiAccess.outputs.values()).map((o) => ({
      id: o.id,
      label: o.name ?? o.id,
    }));
    if (!this.midiOutputId) {
      const iac = this.midiOutputs.find((o) => o.label.includes("IAC Driver"));
      this.midiOutputId = (iac ?? this.midiOutputs[0] ?? null)?.id ?? null;
      this.settings = { ...this.settings, midiOutputId: this.midiOutputId };
    }
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  private getMidiOutput() {
    if (!this.midiAccess || !this.midiOutputId) return null;
    return this.midiAccess.outputs.get(this.midiOutputId) ?? null;
  }

  private loop = () => {
    if (!this.running) return;
    const frameStart = performance.now();
    const now = performance.now();
    if (this.video.videoWidth <= 0 || this.video.videoHeight <= 0 || this.video.readyState < 2) {
      this.raf = requestAnimationFrame(this.loop);
      return;
    }

    const face = this.settings.tracking.face
      ? this.faceLandmarker?.detectForVideo(this.video, now)
      : null;
    const hands = this.settings.tracking.hands
      ? this.handLandmarker?.detectForVideo(this.video, now)
      : null;
    const pose = this.settings.tracking.body
      ? this.poseLandmarker?.detectForVideo(this.video, now)
      : null;

    this.landmarks = this.extractLandmarks(face ?? null, hands ?? null, pose ?? null);
    this.liveRows = this.processMappings(this.landmarks);
    this.lastLatencyMs = performance.now() - frameStart;
    this.frameCount += 1;
    this.emitState(false);
    this.raf = requestAnimationFrame(this.loop);
  };

  private extractLandmarks(
    face: FaceLandmarkerResult | null,
    hands: HandLandmarkerResult | null,
    pose: PoseLandmarkerResult | null,
  ) {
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
        if (handed.toLowerCase().includes("left")) {
          next["hand.left_palm"] = toPoint(handLm[HAND_IDX.wrist]);
          next["hand.left_index"] = toPoint(handLm[HAND_IDX.indexTip]);
        }
        if (handed.toLowerCase().includes("right")) {
          next["hand.right_palm"] = toPoint(handLm[HAND_IDX.wrist]);
          next["hand.right_index"] = toPoint(handLm[HAND_IDX.indexTip]);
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

  private processMappings(landmarks: Partial<Record<LandmarkId, Point2D>>) {
    const rows: RuntimeLiveRow[] = [];
    const out = this.getMidiOutput();
    const status = 0xb0 + (this.settings.midiChannel - 1);
    for (const mapping of this.mappings) {
      if (!mapping.active) continue;
      const source = landmarks[mapping.source];
      if (!source) continue;

      let input = 0;
      if (mapping.axis === "x") input = source.x;
      else if (mapping.axis === "y") input = source.y;
      else if (mapping.axis === "z") input = source.z;
      else {
        const target = landmarks[mapping.distanceTo ?? mapping.source];
        if (!target) continue;
        input = Math.hypot(source.x - target.x, source.y - target.y);
      }

      const normalized = normalize(input, mapping.minValue, mapping.maxValue);
      const targetMidi = scale(normalized, mapping.midiMin, mapping.midiMax);
      const alpha = Math.max(0.05, 1 - mapping.smoothing / 100);
      const prev = this.smoothed.get(mapping.id);
      const smoothed = prev == null ? targetMidi : prev + alpha * (targetMidi - prev);
      this.smoothed.set(mapping.id, smoothed);
      const midiValue = Math.round(clamp(smoothed, 0, 127));

      rows.push({
        mappingId: mapping.id,
        landmark: mapping.source,
        webcamValue: input,
        midiValue,
        cc: mapping.midiCC,
      });

      if (out && this.lastSent.get(mapping.id) !== midiValue) {
        out.send([status, mapping.midiCC, midiValue]);
        this.lastSent.set(mapping.id, midiValue);
      }
    }
    return rows;
  }

  private emitState(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastStateEmit < 50) return;
    this.lastStateEmit = now;
    const runtimeMs = Math.max(now - this.startedAt, 1);
    const fps = this.running ? (this.frameCount * 1000) / runtimeMs : 0;
    const activeTrack = this.stream?.getVideoTracks()?.[0];
    const webcamLabel = activeTrack?.label ?? "No webcam";
    const frameWidth = this.video.videoWidth || 0;
    const frameHeight = this.video.videoHeight || 0;
    const state: RuntimeState = {
      running: this.running,
      fps,
      latencyMs: this.lastLatencyMs,
      webcamLabel,
      frameWidth,
      frameHeight,
      midiConnected: Boolean(this.getMidiOutput()),
      webcams: this.webcams,
      midiOutputs: this.midiOutputs,
      landmarks: this.landmarks,
      liveRows: this.liveRows,
    };
    this.bridge.publishRuntimeState(state);
  }
}

export function WorkerRuntimeRoot() {
  useEffect(() => {
    if (!isWorkerRuntimeMode()) return;
    if (!window.motionMidi || window.motionMidi.role !== "worker") return;
    const engine = new WorkerRuntimeEngine(window.motionMidi);
    void engine.init();
    return () => {
      void engine.dispose();
    };
  }, []);

  return null;
}
