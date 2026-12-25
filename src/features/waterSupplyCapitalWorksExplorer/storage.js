export const STORAGE_KEY = 'chs_water_supply_capital_works_explorer_v1';

const memoryStore = new Map();

function getBrowserStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probeKey = `${STORAGE_KEY}__probe`;
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadExplorerState(fallbackState) {
  const storage = getBrowserStorage();
  try {
    const raw = storage ? storage.getItem(STORAGE_KEY) : memoryStore.get(STORAGE_KEY);
    if (!raw) return fallbackState;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallbackState;
    return {
      records: Array.isArray(parsed.records) ? parsed.records : fallbackState.records,
      correctionQueue: Array.isArray(parsed.correctionQueue)
        ? parsed.correctionQueue
        : fallbackState.correctionQueue,
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : fallbackState.auditLog,
    };
  } catch {
    return fallbackState;
  }
}

export function saveExplorerState(state) {
  const payload = JSON.stringify({
    savedAt: new Date().toISOString(),
    records: state.records,
    correctionQueue: state.correctionQueue,
    auditLog: state.auditLog,
  });
  const storage = getBrowserStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, payload);
      return true;
    } catch {
      memoryStore.set(STORAGE_KEY, payload);
      return false;
    }
  }
  memoryStore.set(STORAGE_KEY, payload);
  return true;
}

export function clearExplorerState() {
  const storage = getBrowserStorage();
  if (storage) {
    try {
      storage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  memoryStore.delete(STORAGE_KEY);
}
