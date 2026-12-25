export const TRACKER_STORAGE_KEY = 'chs_shelter_inspection_tracker_v1';

const fallbackMemory = new Map();

function resolveStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probe = `${TRACKER_STORAGE_KEY}__probe`;
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadTrackerState(initialState) {
  const storage = resolveStorage();
  try {
    const raw = storage
      ? storage.getItem(TRACKER_STORAGE_KEY)
      : fallbackMemory.get(TRACKER_STORAGE_KEY);
    if (!raw) return initialState;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return initialState;
    return {
      records: Array.isArray(parsed.records) ? parsed.records : initialState.records,
      correctionReports: Array.isArray(parsed.correctionReports)
        ? parsed.correctionReports
        : initialState.correctionReports,
      contradictionReviews: Array.isArray(parsed.contradictionReviews)
        ? parsed.contradictionReviews
        : initialState.contradictionReviews,
      auditTrail: Array.isArray(parsed.auditTrail)
        ? parsed.auditTrail
        : initialState.auditTrail,
    };
  } catch {
    return initialState;
  }
}

export function saveTrackerState(state) {
  const serialized = JSON.stringify({
    savedAt: new Date().toISOString(),
    records: state.records,
    correctionReports: state.correctionReports,
    contradictionReviews: state.contradictionReviews,
    auditTrail: state.auditTrail,
  });
  const storage = resolveStorage();
  if (storage) {
    try {
      storage.setItem(TRACKER_STORAGE_KEY, serialized);
      return true;
    } catch {
      fallbackMemory.set(TRACKER_STORAGE_KEY, serialized);
      return false;
    }
  }
  fallbackMemory.set(TRACKER_STORAGE_KEY, serialized);
  return true;
}

export function resetTrackerState() {
  const storage = resolveStorage();
  if (storage) {
    try {
      storage.removeItem(TRACKER_STORAGE_KEY);
    } catch {
      // ignore storage cleanup errors
    }
  }
  fallbackMemory.delete(TRACKER_STORAGE_KEY);
}
