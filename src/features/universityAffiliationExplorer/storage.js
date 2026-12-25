/**
 * Safe browser persistence with automatic in-memory fallback for SSR,
 * private browsing, or restricted storage contexts.
 */

export const STORAGE_KEY = 'civic_help_setu_univ_affiliation_explorer_v1';

const memoryStore = new Map();

function getBrowserStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const testKey = '__univ_affil_probe__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadPersistedState(fallbackState) {
  const storage = getBrowserStorage();
  try {
    const raw = storage ? storage.getItem(STORAGE_KEY) : memoryStore.get(STORAGE_KEY);
    if (!raw) return fallbackState;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallbackState;
    return {
      ...fallbackState,
      ...parsed,
    };
  } catch {
    return fallbackState;
  }
}

export function savePersistedState(state) {
  const storage = getBrowserStorage();
  try {
    const serialized = JSON.stringify(state);
    if (storage) {
      storage.setItem(STORAGE_KEY, serialized);
    } else {
      memoryStore.set(STORAGE_KEY, serialized);
    }
    return true;
  } catch {
    return false;
  }
}

export function clearPersistedState() {
  const storage = getBrowserStorage();
  try {
    if (storage) {
      storage.removeItem(STORAGE_KEY);
    }
    memoryStore.delete(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
