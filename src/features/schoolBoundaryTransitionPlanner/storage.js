/**
 * SSR-safe browser localStorage persistence for user-created drafts,
 * correction requests, local editorial overrides, and family checklist state.
 *
 * Official boundary orders are never mutated in local storage.
 */

export const STORAGE_KEY = 'civicbridge_school_boundary_planner_v1';

export function createEmptyLocalState() {
  return {
    version: 1,
    communitySubmissions: [],
    correctionRequests: [],
    reviewOverrides: {},
    checklistProgress: {},
    savedPlanNote: '',
    updatedAt: null,
  };
}

function getStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

export function loadLocalState() {
  const storage = getStorage();
  if (!storage) return createEmptyLocalState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyLocalState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyLocalState();
    return {
      version: 1,
      communitySubmissions: Array.isArray(parsed.communitySubmissions)
        ? parsed.communitySubmissions
        : [],
      correctionRequests: Array.isArray(parsed.correctionRequests)
        ? parsed.correctionRequests
        : [],
      reviewOverrides:
        parsed.reviewOverrides && typeof parsed.reviewOverrides === 'object'
          ? parsed.reviewOverrides
          : {},
      checklistProgress:
        parsed.checklistProgress && typeof parsed.checklistProgress === 'object'
          ? parsed.checklistProgress
          : {},
      savedPlanNote: typeof parsed.savedPlanNote === 'string' ? parsed.savedPlanNote : '',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return createEmptyLocalState();
  }
}

export function saveLocalState(state) {
  const storage = getStorage();
  const payload = {
    ...createEmptyLocalState(),
    ...state,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  if (!storage) return { saved: false, state: payload };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { saved: true, state: payload };
  } catch {
    return { saved: false, state: payload };
  }
}

export function clearLocalState() {
  const storage = getStorage();
  if (!storage) return { cleared: false };
  try {
    storage.removeItem(STORAGE_KEY);
    return { cleared: true };
  } catch {
    return { cleared: false };
  }
}
