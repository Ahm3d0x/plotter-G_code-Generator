import type { PenProfile, PlotElement } from '../types/plotter';
import {
  buildDefaultPencilProfile,
  createInitialProfiles,
  readLegacySettingsFromStorage,
  sanitizeImportedProfiles,
} from './profiles';

const PROFILES_KEY = 'pp3_profiles_v1';
const ACTIVE_PROFILE_KEY = 'pp3_active_profile_v1';
const PENCIL_SEEDED_KEY = 'pp3_pencil_seeded_v1';
const PAUSE_SAFE_MIGRATED_KEY = 'pp3_pause_safe_v1';
const PAUSE_INTERVAL_MIGRATED_KEY = 'pp3_pause_interval_v2';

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

        if (localStorage.getItem(PAUSE_SAFE_MIGRATED_KEY) !== '1') {
          let migrated = false;
          nextProfiles = nextProfiles.map((p) => {
            if (!p.settings.pauseCmd || p.settings.pauseCmd === 'M25') {
              migrated = true;
              return { ...p, settings: { ...p.settings, pauseCmd: 'G4_60' } };
            }
            return p;
          });
          localStorage.setItem(PAUSE_SAFE_MIGRATED_KEY, '1');
          if (migrated) dirty = true;
        }

        if (localStorage.getItem(PAUSE_INTERVAL_MIGRATED_KEY) !== '1') {
          let migrated = false;
          nextProfiles = nextProfiles.map((p) => {
            const cur = Number(p.settings.pauseMm || '0');
            if (cur > 0 && cur < 30000) {
              migrated = true;
              return { ...p, settings: { ...p.settings, pauseMm: '40000' } };
            }
            return p;
          });
          localStorage.setItem(PAUSE_INTERVAL_MIGRATED_KEY, '1');
          if (migrated) dirty = true;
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
    localStorage.setItem(PAUSE_SAFE_MIGRATED_KEY, '1');
    localStorage.setItem(PAUSE_INTERVAL_MIGRATED_KEY, '1');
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
