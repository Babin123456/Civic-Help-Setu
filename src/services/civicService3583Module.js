/**
 * Public Ration Shop Denial Evidence Builder and Entitlement Recovery Tracker
 * Issue #3583 | Domain: civic-governance
 *
 * Privacy-by-design: Never collects or stores Aadhaar numbers, biometric data,
 * OTPs, passwords, bank account numbers, or raw personal identity documents.
 */

export const MODULE_METADATA = Object.freeze({
  issueNumber: 3583,
  title: 'Public Ration Shop Denial Evidence Builder and Entitlement Recovery Tracker',
  domain: 'civic-governance',
  officialSource: 'https://www.india.gov.in/',
  lastVerified: '2026-12-18',
  status: 'active',
  collectsSensitivePII: false,
});

export const SENSITIVE_FIELD_PATTERNS = Object.freeze([
  { name: 'aadhaar', regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, replacement: '[REDACTED-ID]' },
  { name: 'pan', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/gi, replacement: '[REDACTED-PAN]' },
  { name: 'phone', regex: /\b(?:\+91[\s-]?)?[6-9]\d{9}\b/g, replacement: '[REDACTED-PHONE]' },
  { name: 'email', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z]{2,}\b/gi, replacement: '[REDACTED-EMAIL]' },
  { name: 'bankAccount', regex: /\b\d{9,18}\b/g, replacement: '[REDACTED-ACCOUNT]' },
]);

export const WORKFLOW_STAGES = Object.freeze([
  { id: 'intake', label: 'Citizen Observation & Jurisdiction Intake', order: 1, requiresAuth: false },
  { id: 'evidence', label: 'Evidence & Timeline Preparation', order: 2, requiresAuth: false },
  { id: 'submission', label: 'Official Authority / Grievance Submission', order: 3, requiresAuth: true },
  { id: 'verification', label: 'Authority Verification & Inspection', order: 4, requiresAuth: true },
  { id: 'resolution', label: 'Status Tracking & Escalation', order: 5, requiresAuth: false },
]);

export const DEFAULT_CHECKLIST_ITEMS = Object.freeze([
  { id: 'chk-jurisdiction', label: 'Confirm responsible local/state authority and source URL', mandatory: true, verified: false },
  { id: 'chk-privacy', label: 'Ensure no Aadhaar, biometric, or personal citizen/worker IDs are stored', mandatory: true, verified: false },
  { id: 'chk-evidence', label: 'Record dated timeline, expected vs. actual service delivery', mandatory: true, verified: false },
  { id: 'chk-safety', label: 'Verify compliance/safety warnings and official escalation path', mandatory: true, verified: false },
  { id: 'chk-receipt', label: 'Save masked acknowledgement or complaint reference number', mandatory: false, verified: false },
]);

export function redactSensitiveText(input) {
  if (typeof input !== 'string') return '';
  let output = input;
  for (const pattern of SENSITIVE_FIELD_PATTERNS) {
    output = output.replace(pattern.regex, pattern.replacement);
  }
  return output.trim();
}

export function containsSensitivePII(input) {
  if (typeof input !== 'string' || !input.trim()) return false;
  return SENSITIVE_FIELD_PATTERNS.some((p) => {
    p.regex.lastIndex = 0;
    return p.regex.test(input);
  });
}

export function validateRecordInput(record) {
  const errors = [];
  if (!record || typeof record !== 'object') {
    return { valid: false, errors: ['Record payload must be an object.'] };
  }
  if (!record.jurisdiction || typeof record.jurisdiction !== 'string' || !record.jurisdiction.trim()) {
    errors.push('Jurisdiction is required.');
  }
  if (!record.summary || typeof record.summary !== 'string' || record.summary.trim().length < 5) {
    errors.push('Summary must be at least 5 characters.');
  }
  if (containsSensitivePII(record.summary || '')) {
    errors.push('Sensitive PII (Aadhaar, PAN, phone, email, or bank account) is not permitted.');
  }
  if (record.sourceUrl && !/^https?:\/\//i.test(record.sourceUrl)) {
    errors.push('Source URL must start with http:// or https://.');
  }
  return { valid: errors.length === 0, errors };
}

export function normalizeGuidanceRecord(raw) {
  const validation = validateRecordInput(raw);
  if (!validation.valid) {
    throw new Error('Invalid record: ' + validation.errors.join(' '));
  }
  return {
    id: raw.id || 'rec-' + 3583 + '-' + Date.now(),
    issueNumber: 3583,
    domain: 'civic-governance',
    jurisdiction: raw.jurisdiction.trim(),
    summary: redactSensitiveText(raw.summary),
    sourceUrl: raw.sourceUrl || MODULE_METADATA.officialSource,
    lastVerified: raw.lastVerified || MODULE_METADATA.lastVerified,
    isOfficial: Boolean(raw.isOfficial),
    status: raw.status || 'unverified',
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export function evaluateFreshness(lastVerifiedDate, referenceDate = new Date()) {
  if (!lastVerifiedDate) {
    return { state: 'unknown', ageDays: null, needsReview: true };
  }
  const parsed = new Date(lastVerifiedDate);
  if (Number.isNaN(parsed.getTime())) {
    return { state: 'unknown', ageDays: null, needsReview: true };
  }
  const diffMs = referenceDate.getTime() - parsed.getTime();
  const ageDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (ageDays < 0) {
    return { state: 'future-dated', ageDays, needsReview: true };
  }
  if (ageDays <= 30) {
    return { state: 'fresh', ageDays, needsReview: false };
  }
  if (ageDays <= 90) {
    return { state: 'aging', ageDays, needsReview: false };
  }
  return { state: 'stale', ageDays, needsReview: true };
}

export function buildChecklist(overrides = []) {
  const overrideMap = new Map(overrides.map((o) => [o.id, o]));
  return DEFAULT_CHECKLIST_ITEMS.map((item) => {
    const custom = overrideMap.get(item.id);
    return {
      ...item,
      verified: custom ? Boolean(custom.verified) : item.verified,
    };
  });
}

export function computeChecklistProgress(checklist) {
  if (!Array.isArray(checklist) || checklist.length === 0) {
    return { total: 0, completed: 0, mandatoryRemaining: 0, percent: 0 };
  }
  const total = checklist.length;
  const completed = checklist.filter((c) => c.verified).length;
  const mandatoryRemaining = checklist.filter((c) => c.mandatory && !c.verified).length;
  const percent = Math.round((completed / total) * 100);
  return { total, completed, mandatoryRemaining, percent };
}

export function filterRecords(records, criteria = {}) {
  if (!Array.isArray(records)) return [];
  return records.filter((rec) => {
    if (criteria.jurisdiction && rec.jurisdiction.toLowerCase() !== criteria.jurisdiction.toLowerCase()) {
      return false;
    }
    if (criteria.status && rec.status !== criteria.status) {
      return false;
    }
    if (typeof criteria.isOfficial === 'boolean' && rec.isOfficial !== criteria.isOfficial) {
      return false;
    }
    if (criteria.query) {
      const q = criteria.query.toLowerCase();
      const hay = (rec.summary + ' ' + rec.jurisdiction).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function aggregateMetrics(records) {
  const list = Array.isArray(records) ? records : [];
  const byStatus = { verified: 0, unverified: 0, stale: 0, disputed: 0 };
  let officialCount = 0;
  for (const r of list) {
    if (r.isOfficial) officialCount += 1;
    const key = Object.prototype.hasOwnProperty.call(byStatus, r.status) ? r.status : 'unverified';
    byStatus[key] += 1;
  }
  return {
    total: list.length,
    officialCount,
    communityCount: list.length - officialCount,
    byStatus,
  };
}

export function createInMemoryStore(initialRecords = []) {
  const records = new Map();
  for (const r of initialRecords) {
    const norm = normalizeGuidanceRecord(r);
    records.set(norm.id, norm);
  }
  return {
    list() {
      return Array.from(records.values());
    },
    get(id) {
      return records.get(id) || null;
    },
    upsert(raw) {
      const norm = normalizeGuidanceRecord(raw);
      records.set(norm.id, norm);
      return norm;
    },
    remove(id) {
      return records.delete(id);
    },
    count() {
      return records.size;
    },
  };
}
