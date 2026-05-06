import {
  DEFAULT_MAPPINGS,
  defaultValueRangeByAxis,
  type LandmarkId,
  type Mapping,
  type ValueAxis,
} from "@/lib/mock-data";
import { DEFAULT_RUNTIME_SETTINGS } from "@/lib/runtime-constants";
import type { RuntimeSettings } from "@/lib/runtime-types";

const STORAGE_KEY = "motomi:v1";
const LEGACY_STORAGE_KEYS = ["body-midi-studio:v1"];

function cloneDefaultSettings(): RuntimeSettings {
  return {
    ...DEFAULT_RUNTIME_SETTINGS,
    tracking: { ...DEFAULT_RUNTIME_SETTINGS.tracking },
  };
}

function cloneDefaultMappings(): Mapping[] {
  return JSON.parse(JSON.stringify(DEFAULT_MAPPINGS)) as Mapping[];
}

type PersistedV1 = {
  version: 1;
  mappings: unknown[];
  settings: unknown;
};

const AXES: ValueAxis[] = ["x", "y", "distance"];

function normalizeValueRangeByAxis(raw: unknown): Mapping["valueRangeByAxis"] {
  const base = defaultValueRangeByAxis();
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Record<string, unknown>;
  for (const axis of AXES) {
    const r = o[axis];
    if (r && typeof r === "object" && "min" in r && "max" in r) {
      const min = Number((r as { min: unknown }).min);
      const max = Number((r as { max: unknown }).max);
      if (Number.isFinite(min) && Number.isFinite(max)) {
        base[axis] = { min, max };
      }
    }
  }
  return base;
}

function normalizeSettings(raw: unknown): RuntimeSettings {
  if (!raw || typeof raw !== "object") return cloneDefaultSettings();
  const s = raw as Record<string, unknown>;
  const tracking = s.tracking;
  const t = tracking && typeof tracking === "object" ? (tracking as Record<string, unknown>) : {};
  return {
    webcamId: typeof s.webcamId === "string" || s.webcamId === null ? s.webcamId : null,
    midiOutputId:
      typeof s.midiOutputId === "string" || s.midiOutputId === null ? s.midiOutputId : null,
    midiChannel:
      typeof s.midiChannel === "number" && s.midiChannel >= 1 && s.midiChannel <= 16
        ? s.midiChannel
        : DEFAULT_RUNTIME_SETTINGS.midiChannel,
    tracking: {
      face: typeof t.face === "boolean" ? t.face : DEFAULT_RUNTIME_SETTINGS.tracking.face,
      hands: typeof t.hands === "boolean" ? t.hands : DEFAULT_RUNTIME_SETTINGS.tracking.hands,
      body: typeof t.body === "boolean" ? t.body : DEFAULT_RUNTIME_SETTINGS.tracking.body,
    },
    landmarkView:
      s.landmarkView === "mapped" || s.landmarkView === "all"
        ? s.landmarkView
        : DEFAULT_RUNTIME_SETTINGS.landmarkView,
  };
}

function normalizeMapping(raw: unknown): Mapping | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.id !== "string" || typeof m.source !== "string" || typeof m.axis !== "string") {
    return null;
  }
  const axis = m.axis === "x" || m.axis === "y" || m.axis === "distance" ? m.axis : "y";
  const name = typeof m.name === "string" ? m.name : "Mapping";
  const active = typeof m.active === "boolean" ? m.active : true;
  return {
    id: m.id,
    name,
    active,
    source: m.source as LandmarkId,
    distanceTo: typeof m.distanceTo === "string" ? (m.distanceTo as LandmarkId) : undefined,
    axis,
    valueRangeByAxis: normalizeValueRangeByAxis(m.valueRangeByAxis),
    midiOutputMode: m.midiOutputMode === "note" ? "note" : "cc",
    midiCC: typeof m.midiCC === "number" && m.midiCC >= 0 && m.midiCC <= 127 ? m.midiCC : 1,
    midiMin: typeof m.midiMin === "number" ? Math.max(0, Math.min(127, m.midiMin)) : 0,
    midiMax: typeof m.midiMax === "number" ? Math.max(0, Math.min(127, m.midiMax)) : 127,
    invertOutput: typeof m.invertOutput === "boolean" ? m.invertOutput : false,
    smoothing: typeof m.smoothing === "number" ? Math.max(0, Math.min(100, m.smoothing)) : 30,
  };
}

function normalizeMappings(arr: unknown): Mapping[] {
  if (!Array.isArray(arr) || arr.length === 0) return [];
  const out: Mapping[] = [];
  for (const item of arr) {
    const n = normalizeMapping(item);
    if (n) out.push(n);
  }
  return out;
}

export function parsePersistedAppState(raw: string): {
  mappings: Mapping[];
  settings: RuntimeSettings;
} | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedV1>;
    if (parsed.version !== 1) return null;
    const mappings = normalizeMappings(parsed.mappings ?? []);
    if (mappings.length === 0) return null;
    const settings = normalizeSettings(parsed.settings);
    return { mappings, settings };
  } catch {
    return null;
  }
}

export function createPersistedAppStatePayload(
  mappings: Mapping[],
  settings: RuntimeSettings,
): PersistedV1 {
  return { version: 1, mappings, settings };
}

export function loadPersistedAppState(): { mappings: Mapping[]; settings: RuntimeSettings } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return parsePersistedAppState(raw);

    // Backward compatibility: migrate from older project keys.
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const legacyRaw = localStorage.getItem(legacyKey);
      if (!legacyRaw) continue;
      const parsed = parsePersistedAppState(legacyRaw);
      if (!parsed) continue;
      localStorage.setItem(STORAGE_KEY, legacyRaw);
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function savePersistedAppState(mappings: Mapping[], settings: RuntimeSettings) {
  if (typeof window === "undefined") return;
  try {
    const payload = createPersistedAppStatePayload(mappings, settings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // quota / private mode
  }
}

/**
 * Initial app state for `useState` — must match SSR output. Do not read localStorage here;
 * merge persistence in a client `useEffect` after mount to avoid hydration mismatches.
 */
export function getHydrationSafeInitialAppState(): {
  mappings: Mapping[];
  settings: RuntimeSettings;
} {
  return {
    mappings: cloneDefaultMappings(),
    settings: cloneDefaultSettings(),
  };
}
