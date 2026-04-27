import { useCallback, useEffect, useRef, useState } from "react";
import type { Mapping } from "@/lib/mock-data";
import type {
  MotionMidiBridge,
  RuntimeCommand,
  RuntimeSettings,
  RuntimeState,
} from "@/lib/runtime-types";
import { DEFAULT_RUNTIME_SETTINGS, isWorkerRuntimeMode } from "@/lib/runtime-constants";
import { WorkerRuntimeEngine } from "@/runtime/worker-runtime";

export { DEFAULT_RUNTIME_SETTINGS, isWorkerRuntimeMode };

function makeFallbackState(): RuntimeState {
  return {
    running: false,
    fps: 0,
    latencyMs: 0,
    webcamLabel: "",
    frameWidth: 0,
    frameHeight: 0,
    midiConnected: false,
    webcams: [],
    midiOutputs: [],
    landmarks: {},
    liveRows: [],
  };
}

function makeLocalBridge(): {
  uiBridge: Pick<MotionMidiBridge, "sendRuntimeCommand" | "onRuntimeState">;
  workerBridge: MotionMidiBridge;
} {
  const cmdListeners = new Set<(cmd: RuntimeCommand) => void>();
  const stateListeners = new Set<(state: RuntimeState) => void>();

  const workerBridge: MotionMidiBridge = {
    isElectron: false,
    role: "worker",
    sendRuntimeCommand() {},
    onRuntimeCommand(listener) {
      cmdListeners.add(listener);
      return () => cmdListeners.delete(listener);
    },
    publishRuntimeState(state) {
      stateListeners.forEach((l) => l(state));
    },
    onRuntimeState() {
      return () => {};
    },
  };

  const uiBridge = {
    sendRuntimeCommand(cmd: RuntimeCommand) {
      cmdListeners.forEach((l) => l(cmd));
    },
    onRuntimeState(listener: (state: RuntimeState) => void) {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
  };

  return { uiBridge, workerBridge };
}

export interface RuntimeBridgeResult {
  isElectron: boolean;
  runtimeState: RuntimeState;
  sendCommand: (command: RuntimeCommand) => void;
  synced: boolean;
  cameraStream: MediaStream | null;
}

export function useRuntimeBridge(): RuntimeBridgeResult {
  const [runtimeState, setRuntimeState] = useState<RuntimeState>(makeFallbackState);
  const [synced, setSynced] = useState(false);
  /** MediaStream is not structured-cloneable; keep it in a ref so React dev/profiling never tries to clone it. */
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [, setStreamRevision] = useState(0);

  const isElectron = typeof window !== "undefined" && Boolean(window.motionMidi?.isElectron);

  const sendRef = useRef<((cmd: RuntimeCommand) => void) | null>(null);

  const sendCommand = useCallback((command: RuntimeCommand) => {
    sendRef.current?.(command);
  }, []);

  useEffect(() => {
    if (isWorkerRuntimeMode()) return;

    // Snapshot bridge at effect time to keep the dep array stable.
    const bridge = typeof window !== "undefined" ? window.motionMidi : undefined;
    const electron = Boolean(bridge?.isElectron);

    if (electron && bridge && bridge.role === "ui") {
      sendRef.current = (cmd) => bridge.sendRuntimeCommand(cmd);

      bridge.sendRuntimeCommand({ type: "runtime:request-sync" });

      const unsub = bridge.onRuntimeState((state) => {
        setRuntimeState(state);
        setSynced(true);
      });

      return () => {
        unsub();
        sendRef.current = null;
      };
    }

    if (!electron) {
      const { uiBridge, workerBridge } = makeLocalBridge();
      sendRef.current = (cmd) => uiBridge.sendRuntimeCommand(cmd);

      const engine = new WorkerRuntimeEngine(workerBridge);

      const unsubStream = engine.onStreamChange((stream) => {
        cameraStreamRef.current = stream;
        setStreamRevision((n) => n + 1);
      });

      uiBridge.onRuntimeState((state) => {
        setRuntimeState(state);
        setSynced(true);
      });

      void engine.init();

      return () => {
        void engine.dispose();
        unsubStream();
        sendRef.current = null;
        cameraStreamRef.current = null;
        setStreamRevision((n) => n + 1);
      };
    }
  }, []);

  return {
    isElectron,
    runtimeState,
    sendCommand,
    synced,
    cameraStream: cameraStreamRef.current,
  };
}

export function sendMappings(bridgeSend: (command: RuntimeCommand) => void, mappings: Mapping[]) {
  bridgeSend({ type: "runtime:set-mappings", mappings });
}

export function sendSettings(
  bridgeSend: (command: RuntimeCommand) => void,
  settings: RuntimeSettings,
) {
  bridgeSend({ type: "runtime:set-settings", settings });
}
