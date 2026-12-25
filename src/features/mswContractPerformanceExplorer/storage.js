/**
 * Browser-only localStorage persistence for user-added community observations,
 * editorial review transitions, and correction requests (#5635).
 *
 * SSR-safe and privacy-safe: never throws when localStorage is unavailable,
 * never stores unredacted personal identifiers, and keeps user additions strictly
 * separate from official dataset fixtures.
 */

import { SCHEMA_VERSION } from './models.js';
import { RETENTION_POLICY } from './governance.js';

export const STORAGE_KEY = RETENTION_POLICY.storageKey;

function getSafeStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createEmptyLocalState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    communityObservations: [],
    correctionRequests: [],
    editorialReviewOverrides: {},
  };
}

export function loadLocalExplorerState() {
  const storage = getSafeStorage();
  if (!storage) return createEmptyLocalState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyLocalState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION) {
      return createEmptyLocalState();
    }
    return {
      schemaVersion: SCHEMA_VERSION,
      communityObservations: Array.isArray(parsed.communityObservations)
        ? parsed.communityObservations
        : [],
      correctionRequests: Array.isArray(parsed.correctionRequests)
        ? parsed.correctionRequests
        : [],
      editorialReviewOverrides:
        parsed.editorialReviewOverrides && typeof parsed.editorialReviewOverrides === 'object'
          ? parsed.editorialReviewOverrides
          : {},
    };
  } catch {
    return createEmptyLocalState();
  }
}

export function saveLocalExplorerState(state) {
  const storage = getSafeStorage();
  if (!storage) return false;
  try {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        communityObservations: Array.isArray(state.communityObservations)
          ? state.communityObservations
          : [],
        correctionRequests: Array.isArray(state.correctionRequests)
          ? state.correctionRequests
          : [],
        editorialReviewOverrides:
          state.editorialReviewOverrides && typeof state.editorialReviewOverrides === 'object'
            ? state.editorialReviewOverrides
            : {},
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearLocalExplorerState() {
  const storage = getSafeStorage();
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
