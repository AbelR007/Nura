import { MonthRoster, Nurse, RosterRules, DEFAULT_RULES } from '../types/roster';

const DB_NAME = 'nura_duty_roster_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';

export interface AppBackupPayload {
  version: number;
  exportedAt: string;
  rules: RosterRules;
  nurses: Nurse[];
  rosters: Record<string, MonthRoster>;
}

interface StoredEnvelope<T> {
  updatedAt: number;
  data: T;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Ignore if unsupported
  }
}

export async function saveState<T>(key: string, value: T): Promise<boolean> {
  const envelope: StoredEnvelope<T> = { updatedAt: Date.now(), data: value };
  let savedAny = false;

  try {
    localStorage.setItem(`nura_${key}`, JSON.stringify(envelope));
    savedAny = true;
  } catch {
    // Ignore quota errors on localStorage mirror
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(envelope, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    savedAny = true;
  } catch {
    // Fallback to localStorage mirror status
  }

  return savedAny;
}

function unwrapEnvelope<T>(raw: unknown): StoredEnvelope<T> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<StoredEnvelope<T>>;
  if (typeof obj.updatedAt === 'number' && 'data' in obj && obj.data !== undefined) {
    return { updatedAt: obj.updatedAt, data: obj.data as T };
  }
  // Legacy un-enveloped value
  return { updatedAt: 0, data: raw as T };
}

export async function loadState<T>(key: string, fallback: T): Promise<T> {
  let idbEnv: StoredEnvelope<T> | null = null;
  let lsEnv: StoredEnvelope<T> | null = null;

  try {
    const db = await openDB();
    const val = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    idbEnv = unwrapEnvelope<T>(val);
  } catch {
    // Ignore IDB read failure
  }

  try {
    const raw = localStorage.getItem(`nura_${key}`) ?? localStorage.getItem(`picu_${key}`);
    if (raw) {
      lsEnv = unwrapEnvelope<T>(JSON.parse(raw));
    }
  } catch {
    // Ignore corrupted localStorage
  }

  if (idbEnv && lsEnv) {
    return lsEnv.updatedAt > idbEnv.updatedAt ? lsEnv.data : idbEnv.data;
  }
  if (idbEnv) return idbEnv.data;
  if (lsEnv) return lsEnv.data;
  return fallback;
}

export function downloadJsonBackup(payload: AppBackupPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Nura_Roster_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function mergeRules(partial?: Partial<RosterRules>): RosterRules {
  if (!partial) return DEFAULT_RULES;
  return {
    staffing: {
      M: { ...DEFAULT_RULES.staffing.M, ...(partial.staffing?.M ?? {}) },
      E: { ...DEFAULT_RULES.staffing.E, ...(partial.staffing?.E ?? {}) },
      N: { ...DEFAULT_RULES.staffing.N, ...(partial.staffing?.N ?? {}) },
    },
    skillMix: {
      M: { ...DEFAULT_RULES.skillMix.M, ...(partial.skillMix?.M ?? {}) },
      E: { ...DEFAULT_RULES.skillMix.E, ...(partial.skillMix?.E ?? {}) },
      N: { ...DEFAULT_RULES.skillMix.N, ...(partial.skillMix?.N ?? {}) },
    },
    nightRules: { ...DEFAULT_RULES.nightRules, ...(partial.nightRules ?? {}) },
    offRules: { ...DEFAULT_RULES.offRules, ...(partial.offRules ?? {}) },
    forbiddenTransitions: {
      ...DEFAULT_RULES.forbiddenTransitions,
      ...(partial.forbiddenTransitions ?? {}),
    },
  };
}

export function parseBackupFile(jsonText: string): AppBackupPayload {
  const parsed = JSON.parse(jsonText) as Partial<AppBackupPayload>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.nurses) ||
    !parsed.rosters ||
    typeof parsed.rosters !== 'object' ||
    Array.isArray(parsed.rosters)
  ) {
    throw new Error('Invalid backup file format. Please select a valid Nura backup JSON file.');
  }
  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    rules: mergeRules(parsed.rules),
    nurses: parsed.nurses,
    rosters: parsed.rosters,
  };
}
