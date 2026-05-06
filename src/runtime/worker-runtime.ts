import { useEffect } from "react";
import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
} from "@mediapipe/tasks-vision";
import { type LandmarkId, type Mapping } from "@/lib/mock-data";
import {
  DEFAULT_RUNTIME_SETTINGS,
  isLikelyIacMidiPort,
  isWorkerRuntimeMode,
} from "@/lib/runtime-constants";
import { extractLandmarks } from "@/runtime/landmark-extraction";
import type {
  DeviceInfo,
  Point2D,
  RuntimeCommand,
  RuntimeLiveRow,
  RuntimeSettings,
  RuntimeState,
} from "@/lib/runtime-types";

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

/** Mirror-consistent 0..1 for X: matches mirrored video (stage uses 1 - x in overlay). */
function mirrorX(x: number) {
  return 1 - x;
}

function orderedInputRange(min: number, max: number): [number, number] {
  if (min <= max) return [min, max];
  return [max, min];
}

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

type VisionWorkerFromMain =
  | { type: "init"; tracking: RuntimeSettings["tracking"] }
  | { type: "set-tracking"; tracking: RuntimeSettings["tracking"] }
  | { type: "frame"; bitmap: ImageBitmap };

type VisionWorkerToMain =
  | { type: "ready" }
  | { type: "init-error"; message: string }
  | { type: "landmarks"; landmarks: Partial<Record<LandmarkId, Point2D>> };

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
  /** Single note voice on the current MIDI channel (last mapping that changed note wins). */
  private globalNoteVoice: { note: number; ownerMappingId: string } | null = null;
  private landmarks: Partial<Record<LandmarkId, Point2D>> = {};
  private liveRows: RuntimeLiveRow[] = [];
  private faceLandmarker: FaceLandmarker | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private poseLandmarker: PoseLandmarker | null = null;
  private lastLatencyMs = 0;
  private streamListeners = new Set<(stream: MediaStream | null) => void>();
  /** MediaPipe runs here (off UI thread) when supported — same tab as React, not the Electron worker window. */
  private visionWorker: Worker | null = null;
  private visionWorkerReady = false;
  private visionBusy = false;
  private lastVisionFrameStart = 0;
  private visionBusySince = 0;
  private visionInitHandlers: { ok: () => void; err: (e: Error) => void } | null = null;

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

  private get useVisionWorker(): boolean {
    return typeof Worker !== "undefined" && !isWorkerRuntimeMode();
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
    this.visionWorker?.terminate();
    this.visionWorker = null;
    this.visionWorkerReady = false;
    this.visionBusy = false;
  }

  private async handleCommand(command: RuntimeCommand) {
    switch (command.type) {
      case "runtime:start":
        await this.start();
        break;
      case "runtime:stop":
        this.stop();
        break;
      case "runtime:set-mappings": {
        const out = this.getMidiOutput();
        const ch = this.settings.midiChannel - 1;
        if (
          this.globalNoteVoice &&
          !command.mappings.some((m) => m.id === this.globalNoteVoice!.ownerMappingId)
        ) {
          if (out) {
            out.send([0x80 | ch, this.globalNoteVoice.note, 0]);
          }
          this.globalNoteVoice = null;
        }
        this.mappings = command.mappings;
        this.liveRows = this.processMappings(this.landmarks, { sendMidi: this.running });
        this.emitState(true);
        break;
      }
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
    if (this.useVisionWorker && this.visionWorkerReady && this.visionWorker) {
      this.visionWorker.postMessage({
        type: "set-tracking",
        tracking: settings.tracking,
      } satisfies VisionWorkerFromMain);
    }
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
    if (this.useVisionWorker) {
      try {
        await this.initVisionWorker();
        this.visionWorkerReady = true;
      } catch {
        this.visionWorker?.terminate();
        this.visionWorker = null;
        this.visionWorkerReady = false;
        await this.ensureDetectors();
      }
    } else {
      await this.ensureDetectors();
    }
    await this.startCamera();
    this.loop();
  }

  private initVisionWorker(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.visionWorker = new Worker(new URL("./vision-inference-worker.ts", import.meta.url), {
        type: "module",
      });
      this.visionInitHandlers = {
        ok: resolve,
        err: reject,
      };
      this.visionWorker.onmessage = (e: MessageEvent<VisionWorkerToMain>) => {
        this.onVisionWorkerMessage(e.data);
      };
      this.visionWorker.postMessage({
        type: "init",
        tracking: this.settings.tracking,
      } satisfies VisionWorkerFromMain);
    });
  }

  private onVisionWorkerMessage(data: VisionWorkerToMain) {
    if (data.type === "ready") {
      this.visionInitHandlers?.ok();
      this.visionInitHandlers = null;
      return;
    }
    if (data.type === "init-error") {
      this.visionInitHandlers?.err(new Error(data.message));
      this.visionInitHandlers = null;
      return;
    }
    if (data.type === "landmarks") {
      this.visionBusy = false;
      this.landmarks = data.landmarks;
      this.liveRows = this.processMappings(this.landmarks);
      this.lastLatencyMs = performance.now() - this.lastVisionFrameStart;
      this.frameCount += 1;
      this.emitState(false);
    }
  }

  private stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.visionBusy = false;
    this.stopCamera();
    this.landmarks = {};
    this.liveRows = [];
    this.emitState(true);
  }

  private async ensureDetectors() {
    if (this.faceLandmarker && this.handLandmarker && this.poseLandmarker) return;
    await withSuppressedVisionLogs(async () => {
      const vision = await FilesetResolver.forVisionTasks(VISION_WASM_ROOT);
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
    });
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
    try {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
    } catch {
      this.midiAccess = null;
      this.midiOutputs = [];
      return;
    }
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
      const iac = this.midiOutputs.find((o) => isLikelyIacMidiPort(o.label));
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
    this.raf = requestAnimationFrame(this.loop);

    if (this.video.videoWidth <= 0 || this.video.videoHeight <= 0 || this.video.readyState < 2) {
      return;
    }

    if (this.useVisionWorker && this.visionWorkerReady && this.visionWorker) {
      const now = performance.now();
      if (this.visionBusy) {
        if (now - this.visionBusySince > 2500) {
          this.visionBusy = false;
        } else {
          return;
        }
      }
      this.visionBusy = true;
      this.visionBusySince = now;
      this.lastVisionFrameStart = now;
      createImageBitmap(this.video)
        .then((bitmap) => {
          this.visionWorker!.postMessage({ type: "frame", bitmap } satisfies VisionWorkerFromMain, [
            bitmap,
          ]);
        })
        .catch(() => {
          this.visionBusy = false;
        });
      return;
    }

    const frameStart = performance.now();
    const now = performance.now();
    const face = this.settings.tracking.face
      ? this.faceLandmarker?.detectForVideo(this.video, now)
      : null;
    const hands = this.settings.tracking.hands
      ? this.handLandmarker?.detectForVideo(this.video, now)
      : null;
    const pose = this.settings.tracking.body
      ? this.poseLandmarker?.detectForVideo(this.video, now)
      : null;

    this.landmarks = extractLandmarks(face ?? null, hands ?? null, pose ?? null);
    this.liveRows = this.processMappings(this.landmarks);
    this.lastLatencyMs = performance.now() - frameStart;
    this.frameCount += 1;
    this.emitState(false);
  };

  private processMappings(
    landmarks: Partial<Record<LandmarkId, Point2D>>,
    options?: { sendMidi?: boolean },
  ) {
    const rows: RuntimeLiveRow[] = [];
    const sendMidi = options?.sendMidi ?? true;
    const out = sendMidi ? this.getMidiOutput() : null;
    const ch = this.settings.midiChannel - 1;
    const statusCC = 0xb0 | ch;
    const statusNoteOn = 0x90 | ch;
    const statusNoteOff = 0x80 | ch;
    const NOTE_VELOCITY = 100;

    const releaseGlobalNoteIfOwner = (ownerId: string) => {
      if (!this.globalNoteVoice || this.globalNoteVoice.ownerMappingId !== ownerId) return;
      if (out) {
        out.send([statusNoteOff, this.globalNoteVoice.note, 0]);
      }
      this.globalNoteVoice = null;
    };

    for (const mapping of this.mappings) {
      const outputMode = mapping.midiOutputMode ?? "cc";

      if (!mapping.active) {
        if (outputMode === "note") {
          releaseGlobalNoteIfOwner(mapping.id);
          this.lastSent.delete(mapping.id);
        }
        rows.push({
          mappingId: mapping.id,
          mappingName: mapping.name,
          active: false,
          landmark: mapping.source,
          valueType: mapping.axis,
          webcamValue: 0,
          midiValue: 0,
          outputMode,
          cc: mapping.midiCC,
        });
        continue;
      }

      if (outputMode === "cc" && this.globalNoteVoice?.ownerMappingId === mapping.id) {
        releaseGlobalNoteIfOwner(mapping.id);
      }

      const source = landmarks[mapping.source];
      let input = 0;
      let canCompute = false;

      if (mapping.axis === "distance") {
        const target = landmarks[mapping.distanceTo ?? mapping.source];
        if (source && target) {
          input = Math.hypot(source.x - target.x, source.y - target.y);
          canCompute = true;
        }
      } else if (source) {
        if (mapping.axis === "x") input = mirrorX(source.x);
        else if (mapping.axis === "y") input = source.y;
        canCompute = true;
      }

      if (!canCompute) {
        if (outputMode === "note") {
          releaseGlobalNoteIfOwner(mapping.id);
          this.lastSent.delete(mapping.id);
        }
        rows.push({
          mappingId: mapping.id,
          mappingName: mapping.name,
          active: true,
          landmark: mapping.source,
          valueType: mapping.axis,
          webcamValue: 0,
          midiValue: 0,
          outputMode,
          cc: mapping.midiCC,
        });
        continue;
      }

      const { min, max } = mapping.valueRangeByAxis[mapping.axis];
      const [lo, hi] = orderedInputRange(min, max);
      const normalized = normalize(input, lo, hi);
      let targetMidi = scale(normalized, mapping.midiMin, mapping.midiMax);
      if (mapping.invertOutput) {
        // Invert within the selected output range, so low becomes high and vice versa.
        targetMidi = mapping.midiMin + mapping.midiMax - targetMidi;
      }
      const alpha = Math.max(0.05, 1 - mapping.smoothing / 100);
      const prev = this.smoothed.get(mapping.id);
      const smoothed = prev == null ? targetMidi : prev + alpha * (targetMidi - prev);
      this.smoothed.set(mapping.id, smoothed);
      const midiValue = Math.round(clamp(smoothed, 0, 127));

      rows.push({
        mappingId: mapping.id,
        mappingName: mapping.name,
        active: true,
        landmark: mapping.source,
        valueType: mapping.axis,
        webcamValue: input,
        midiValue,
        outputMode,
        cc: mapping.midiCC,
      });

      if (!out) continue;

      if (outputMode === "cc") {
        if (this.lastSent.get(mapping.id) !== midiValue) {
          out.send([statusCC, mapping.midiCC, midiValue]);
          this.lastSent.set(mapping.id, midiValue);
        }
        continue;
      }

      const noteN = midiValue;
      const prevSent = this.lastSent.get(mapping.id);
      if (prevSent === noteN) continue;

      if (this.globalNoteVoice && this.globalNoteVoice.note !== noteN) {
        out.send([statusNoteOff, this.globalNoteVoice.note, 0]);
      }

      const needNoteOn =
        !this.globalNoteVoice ||
        this.globalNoteVoice.note !== noteN ||
        this.globalNoteVoice.ownerMappingId !== mapping.id;
      if (needNoteOn) {
        out.send([statusNoteOn, noteN, NOTE_VELOCITY]);
      }
      this.globalNoteVoice = { note: noteN, ownerMappingId: mapping.id };
      this.lastSent.set(mapping.id, noteN);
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
