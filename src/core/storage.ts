import type { CustomPressTestConfig, PenProfile, PlotElement, StripParams } from '../types/plotter';
import {
  buildDefaultPencilProfile,
  createInitialProfiles,
  readLegacySettingsFromStorage,
  sanitizeImportedProfiles,
} from './profiles';

const PROFILES_KEY = 'pp3_profiles_v1';
const ACTIVE_PROFILE_KEY = 'pp3_active_profile_v1';
const PENCIL_SEEDED_KEY = 'pp3_pencil_seeded_v1';
const CAL_SPEED_MIGRATED_KEY = 'pp3_cal_speed_v4';
const STRIP_PARAMS_KEY = 'pp3_strip_params_v1';
const CUSTOM_PRESS_KEY = 'pp3_custom_press_v1';

export const DEFAULT_CUSTOM_PRESS_CONFIG: CustomPressTestConfig = {
  startPress: 0.2,
  stepPress: 0.4,
  count: 6,
  repeatsStart: 1,
  repeatsStep: 1,
  lineLength: 75,
};

const DB_NAME = 'centauri_plotter_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const WORKSPACE_KEY = 'current_elements';

export interface StoredProfilesState {
  profiles: PenProfile[];
  activeProfileId: string;
}

export function loadProfilesState(): StoredProfilesState {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    const activeId = localStorage.getItem(ACTIVE_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const valid = sanitizeImportedProfiles(parsed);
      if (valid && valid.length > 0) {
        const chosenId = valid.some((p) => p.id === activeId) ? activeId! : valid[0].id;
        const alreadySeeded = localStorage.getItem(PENCIL_SEEDED_KEY) === '1';
        const hasPencil = valid.some(
          (p) => p.id === 'default-pencil-hb' || /رصاص|pencil/i.test(p.name)
        );
        let nextProfiles = valid;
        let dirty = false;

        if (!alreadySeeded && !hasPencil) {
          const base = nextProfiles.find((p) => p.id === chosenId) || nextProfiles[0];
          const pencil = buildDefaultPencilProfile(base.settings, 'pencil-hb');
          nextProfiles = [...nextProfiles, pencil];
          localStorage.setItem(PENCIL_SEEDED_KEY, '1');
          dirty = true;
        }

        if (localStorage.getItem(CAL_SPEED_MIGRATED_KEY) !== '1') {
          nextProfiles = nextProfiles.map((p) => {
            const s = { ...p.settings };
            let changed = false;
            if (s.th === '1.1') {
              s.th = '0';
              changed = true;
            }
            const curVd = parseFloat(s.vd);
            if (!Number.isNaN(curVd) && curVd <= 50) {
              s.vd = /رصاص|pencil/i.test(p.name) ? '105' : '110';
              s.acc = '2200';
              s.vt = '220';
              changed = true;
            }
            if (p.id === 'default-pencil-hb' && (s.phv === '2.8' || s.phv === '1.4' || s.phv === '1.8')) {
              s.pl = '0.1';
              s.press = '0.6';
              s.phv = '2.4';
              changed = true;
            }
            if (p.id === 'default-pen' && s.pl === '0.4' && s.phv === '1.5') {
              s.pl = '0.15';
              s.press = '0.8';
              s.phv = '2.0';
              changed = true;
            }
            if (changed) {
              dirty = true;
              return { ...p, settings: s };
            }
            return p;
          });
          localStorage.setItem(CAL_SPEED_MIGRATED_KEY, '1');
        }

        if (dirty) {
          localStorage.setItem(PROFILES_KEY, JSON.stringify(nextProfiles));
        }
        return { profiles: nextProfiles, activeProfileId: chosenId };
      }
    }
    const legacy = readLegacySettingsFromStorage((k) => localStorage.getItem(k));
    const initial = createInitialProfiles(legacy);
    localStorage.setItem(PENCIL_SEEDED_KEY, '1');
    return { profiles: initial, activeProfileId: initial[0].id };
  } catch {
    const initial = createInitialProfiles();
    return { profiles: initial, activeProfileId: initial[0].id };
  }
}

export function saveProfilesState(profiles: PenProfile[], activeProfileId: string): void {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
    localStorage.setItem(ACTIVE_PROFILE_KEY, activeProfileId);
  } catch {
    // Storage quota or restricted privacy mode
  }
}

export function loadSavedStripParams(): Partial<StripParams> | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STRIP_PARAMS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StripParams>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStripParams(params: StripParams): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STRIP_PARAMS_KEY, JSON.stringify(params));
  } catch {
    // Storage quota or restricted privacy mode
  }
}

export function loadSavedCustomPressConfig(): Partial<CustomPressTestConfig> | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CUSTOM_PRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomPressTestConfig>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCustomPressConfig(cfg: CustomPressTestConfig): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CUSTOM_PRESS_KEY, JSON.stringify(cfg));
  } catch {
    // Storage quota or restricted privacy mode
  }
}

function openWorkspaceDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadSavedElements(): Promise<PlotElement[]> {
  const db = await openWorkspaceDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(WORKSPACE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (Array.isArray(val)) {
          resolve(
            val
              .filter((o) => o && Array.isArray(o.base))
              .map((o) => ({ ...o, c: null }))
          );
        } else {
          resolve([]);
        }
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveWorkspaceElements(elements: PlotElement[]): Promise<void> {
  const db = await openWorkspaceDb();
  if (!db) return;
  const serializable = elements.map((el) => ({ ...el, c: null }));
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(serializable, WORKSPACE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
