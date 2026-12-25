/**
 * Ingestion validation, deterministic SHA-256 checksums, duplicate detection,
 * source version updates, disclosure reconciliation, and source-health monitoring (#5635).
 */

import {
  ALLOWED_UNITS,
  FRESHNESS_STATUS,
  PROVENANCE,
  computeFreshnessStatus,
  daysBetweenIsoDates,
  findForbiddenVerdictKeys,
  hasUnsupportedVerdictText,
  indexById,
  isSafeHttpsUrl,
  isValidIsoDate,
  isValidReportingPeriodId,
} from './models.js';

// Pure-JS SHA-256 (FIPS 180-4) so checksums are deterministic and synchronous
// across browsers, Node, jsdom, and SSR without external dependencies.
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(value, shift) {
  return (value >>> shift) | (value << (32 - shift));
}

function utf8ToBytes(str) {
  if (typeof TextEncoder !== 'undefined') {
    return Array.from(new TextEncoder().encode(str));
  }
  const utf8 = unescape(encodeURIComponent(str));
  const bytes = new Array(utf8.length);
  for (let i = 0; i < utf8.length; i += 1) {
    bytes[i] = utf8.charCodeAt(i);
  }
  return bytes;
}

export function computeSha256(input) {
  const serialized = typeof input === 'string' ? input : JSON.stringify(input);
  const bytes = utf8ToBytes(serialized);
  const bitLen = bytes.length * 8;

  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) {
    bytes.push(0);
  }

  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  bytes.push((highBits >>> 24) & 0xff, (highBits >>> 16) & 0xff, (highBits >>> 8) & 0xff, highBits & 0xff);
  bytes.push((lowBits >>> 24) & 0xff, (lowBits >>> 16) & 0xff, (lowBits >>> 8) & 0xff, lowBits & 0xff);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Array(64);
  for (let i = 0; i < bytes.length; i += 64) {
    for (let t = 0; t < 16; t += 1) {
      const j = i + t * 4;
      w[t] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
    }
    for (let t = 16; t < 64; t += 1) {
      const s0 = (rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)) >>> 0;
      const s1 = (rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)) >>> 0;
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let t = 0; t < 64; t += 1) {
      const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + S1 + ch + SHA256_K[t] + w[t]) >>> 0;
      const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

export function isValidSha256(checksum) {
  return typeof checksum === 'string' && /^[a-f0-9]{64}$/i.test(checksum.trim());
}

export function canonicalizeUrl(url) {
  if (typeof url !== 'string') return '';
  try {
    const parsed = new URL(url.trim());
    parsed.hash = '';
    const path = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${path}${parsed.search}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

/**
 * Validates a single normalized record prior to ingestion.
 * Returns { valid, errors, warnings }.
 */
export function validateIngestionRecord(entityType, record, context = {}) {
  const errors = [];
  const warnings = [];

  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return { valid: false, errors: ['Record must be a non-null object.'], warnings };
  }

  if (!record.id || typeof record.id !== 'string' || !record.id.trim()) {
    errors.push('Missing required string field: id.');
  }

  // Block unsupported verdict keys on every entity type.
  const forbiddenKeys = findForbiddenVerdictKeys(record);
  if (forbiddenKeys.length > 0) {
    errors.push(`Unsupported verdict fields rejected: ${forbiddenKeys.join(', ')}.`);
  }

  // Check free-text fields for prohibited verdict phrasing.
  for (const field of ['summary', 'notes', 'description', 'title', 'findingText', 'directiveText']) {
    if (typeof record[field] === 'string' && hasUnsupportedVerdictText(record[field])) {
      errors.push(`Field "${field}" contains unsupported performance/legal verdict language.`);
    }
  }

  const validProvenances = Object.values(PROVENANCE);

  if (entityType === 'document') {
    if (!validProvenances.includes(record.provenance)) {
      errors.push(`Document provenance must be one of: ${validProvenances.join(', ')}.`);
    }
    if (record.provenance === PROVENANCE.OFFICIAL) {
      if (!isSafeHttpsUrl(record.sourceUrl)) {
        errors.push('Official documents must include a valid HTTPS sourceUrl.');
      }
      if (!isValidIsoDate(record.retrievedAt)) {
        errors.push('Official documents must include an ISO retrievedAt timestamp.');
      }
    }
    if (record.lastVerifiedDate && !isValidIsoDate(record.lastVerifiedDate)) {
      errors.push('Document lastVerifiedDate must be a valid ISO date.');
    }
    if (record.checksum) {
      if (!isValidSha256(record.checksum)) {
        errors.push('Document checksum must be a 64-character hex SHA-256 digest.');
      }
    } else if (record.provenance === PROVENANCE.OFFICIAL) {
      warnings.push('Official document is missing a SHA-256 checksum; record why if unavailable.');
    }
    if (!Array.isArray(record.versionHistory) || record.versionHistory.length === 0) {
      warnings.push('Document has no versionHistory entries.');
    }
  }

  if (entityType === 'performanceDisclosure') {
    if (record.provenance !== PROVENANCE.OFFICIAL) {
      errors.push('Performance disclosures must carry provenance "official"; keep community data separate.');
    }
    if (!isValidReportingPeriodId(record.reportingPeriodId)) {
      errors.push('Performance disclosure requires reportingPeriodId in YYYY-MM format.');
    }
    if (!record.contractId) errors.push('Performance disclosure requires contractId.');
    if (!record.assetId) errors.push('Performance disclosure requires assetId.');
    if (!record.documentId) errors.push('Performance disclosure requires source documentId.');
    if (!isValidIsoDate(record.lastVerifiedDate)) {
      errors.push('Performance disclosure requires a valid ISO lastVerifiedDate.');
    }
    if (!Array.isArray(record.metrics) || record.metrics.length === 0) {
      errors.push('Performance disclosure must include at least one metric quantity.');
    } else {
      record.metrics.forEach((metric, idx) => {
        if (!metric || typeof metric !== 'object') {
          errors.push(`metrics[${idx}] must be an object.`);
          return;
        }
        if (!metric.metric || typeof metric.metric !== 'string') {
          errors.push(`metrics[${idx}] is missing metric name.`);
        }
        if (!ALLOWED_UNITS.includes(metric.unit)) {
          errors.push(`metrics[${idx}] has unsupported unit "${metric.unit}".`);
        }
        if (metric.value !== null && (typeof metric.value !== 'number' || !Number.isFinite(metric.value))) {
          errors.push(`metrics[${idx}] value must be a finite number or null.`);
        }
      });
    }
    if (context.contractsById && record.contractId && !context.contractsById.has(record.contractId)) {
      errors.push(`Referenced contractId "${record.contractId}" was not found.`);
    }
    if (context.assetsById && record.assetId && !context.assetsById.has(record.assetId)) {
      errors.push(`Referenced assetId "${record.assetId}" was not found.`);
    }
    if (context.documentsById && record.documentId && !context.documentsById.has(record.documentId)) {
      errors.push(`Referenced documentId "${record.documentId}" was not found.`);
    }
  }

  if (entityType === 'contract') {
    if (!record.authorityId) errors.push('Contract requires authorityId.');
    if (!record.assetId) errors.push('Contract requires assetId.');
    if (!record.locationId) errors.push('Contract requires locationId.');
    if (!isValidIsoDate(record.startDate)) errors.push('Contract requires ISO startDate.');
    if (!isValidIsoDate(record.endDate)) errors.push('Contract requires ISO endDate.');
    if (!Array.isArray(record.serviceTargets) || record.serviceTargets.length === 0) {
      errors.push('Contract requires at least one service target with unit.');
    } else {
      record.serviceTargets.forEach((target, idx) => {
        if (!ALLOWED_UNITS.includes(target?.unit)) {
          errors.push(`serviceTargets[${idx}] has invalid unit "${target?.unit}".`);
        }
        if (typeof target?.value !== 'number' || !Number.isFinite(target.value)) {
          errors.push(`serviceTargets[${idx}] must have a numeric target value.`);
        }
      });
    }
  }

  if (entityType === 'communityObservation') {
    if (record.provenance !== PROVENANCE.COMMUNITY) {
      errors.push('Community observation must carry provenance "community".');
    }
    if (!isValidIsoDate(record.observedDate)) {
      errors.push('Community observation requires a valid ISO observedDate.');
    }
    if (record.reportingPeriodId && !isValidReportingPeriodId(record.reportingPeriodId)) {
      errors.push('Community observation reportingPeriodId must be YYYY-MM.');
    }
    if (record.value !== null && record.value !== undefined) {
      if (typeof record.value !== 'number' || !Number.isFinite(record.value)) {
        errors.push('Community observation numeric value must be finite or null.');
      }
      if (!ALLOWED_UNITS.includes(record.unit)) {
        errors.push(`Community observation with a value requires a valid unit.`);
      }
    }
  }

  if (entityType === 'inspectionFinding' || entityType === 'correctiveNotice') {
    if (record.provenance !== PROVENANCE.OFFICIAL) {
      errors.push(`${entityType} must carry provenance "official".`);
    }
    if (!record.contractId || !record.assetId || !record.documentId) {
      errors.push(`${entityType} requires contractId, assetId, and documentId.`);
    }
    if (!isValidIsoDate(record.issuedDate)) {
      errors.push(`${entityType} requires valid ISO issuedDate.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function validateDatasetIntegrity(dataset) {
  const contractsById = indexById(dataset.contracts);
  const assetsById = indexById(dataset.assets);
  const documentsById = indexById(dataset.documents);
  const context = { contractsById, assetsById, documentsById };

  const checks = [
    ...dataset.documents.map((d) => ({ entityType: 'document', id: d.id, ...validateIngestionRecord('document', d, context) })),
    ...dataset.contracts.map((c) => ({ entityType: 'contract', id: c.id, ...validateIngestionRecord('contract', c, context) })),
    ...dataset.performanceDisclosures.map((p) => ({
      entityType: 'performanceDisclosure',
      id: p.id,
      ...validateIngestionRecord('performanceDisclosure', p, context),
    })),
    ...dataset.inspectionFindings.map((i) => ({
      entityType: 'inspectionFinding',
      id: i.id,
      ...validateIngestionRecord('inspectionFinding', i, context),
    })),
    ...dataset.correctiveNotices.map((n) => ({
      entityType: 'correctiveNotice',
      id: n.id,
      ...validateIngestionRecord('correctiveNotice', n, context),
    })),
    ...dataset.communityObservations.map((o) => ({
      entityType: 'communityObservation',
      id: o.id,
      ...validateIngestionRecord('communityObservation', o, context),
    })),
  ];

  const errorCount = checks.reduce((sum, item) => sum + item.errors.length, 0);
  const warningCount = checks.reduce((sum, item) => sum + item.warnings.length, 0);
  return {
    valid: errorCount === 0,
    errorCount,
    warningCount,
    results: checks,
  };
}

/**
 * Detects exact ID duplicates, exact SHA-256 content duplicates,
 * and composite-key collisions (e.g., same contract + period + source URL).
 */
export function detectDuplicates(records = [], entityType = 'document') {
  const seenIds = new Map();
  const seenChecksums = new Map();
  const seenComposites = new Map();
  const duplicates = [];

  records.forEach((record, index) => {
    if (!record || typeof record !== 'object') return;

    if (record.id) {
      if (seenIds.has(record.id)) {
        duplicates.push({
          reason: 'duplicate_id',
          entityType,
          key: record.id,
          primaryIndex: seenIds.get(record.id),
          duplicateIndex: index,
          duplicateId: record.id,
        });
      } else {
        seenIds.set(record.id, index);
      }
    }

    if (entityType === 'document' && record.checksum && isValidSha256(record.checksum)) {
      const normalized = record.checksum.toLowerCase();
      if (seenChecksums.has(normalized)) {
        duplicates.push({
          reason: 'duplicate_checksum',
          entityType,
          key: normalized,
          primaryId: seenChecksums.get(normalized).id,
          duplicateId: record.id,
        });
      } else {
        seenChecksums.set(normalized, { index, id: record.id });
      }
    }

    let compositeKey = null;
    if (entityType === 'document' && record.sourceUrl) {
      compositeKey = `${canonicalizeUrl(record.sourceUrl)}|${record.reportingPeriodId || ''}|${record.docType || ''}`;
    } else if (entityType === 'performanceDisclosure') {
      compositeKey = `${record.contractId || ''}|${record.assetId || ''}|${record.reportingPeriodId || ''}|${record.documentId || ''}`;
    } else if (entityType === 'communityObservation') {
      compositeKey = `${record.contractId || ''}|${record.observedDate || ''}|${String(record.summary || '').trim().toLowerCase()}`;
    }

    if (compositeKey && compositeKey.replace(/\|/g, '') !== '') {
      if (seenComposites.has(compositeKey)) {
        duplicates.push({
          reason: 'composite_key_collision',
          entityType,
          key: compositeKey,
          primaryId: seenComposites.get(compositeKey).id,
          duplicateId: record.id,
        });
      } else {
        seenComposites.set(compositeKey, { index, id: record.id });
      }
    }
  });

  return {
    entityType,
    totalScanned: records.length,
    hasDuplicates: duplicates.length > 0,
    duplicates,
  };
}

/**
 * Applies a source document update while preserving versionHistory, previous checksums,
 * retrieval timestamps, and flagging potential conflicts when revisions differ.
 */
export function applySourceUpdate(existingDoc, incomingDoc) {
  if (!existingDoc || !incomingDoc) {
    throw new Error('Both existingDoc and incomingDoc are required to apply a source update.');
  }
  const incomingChecksum = incomingDoc.checksum || computeSha256({
    title: incomingDoc.title,
    sourceUrl: incomingDoc.sourceUrl,
    contentSummary: incomingDoc.contentSummary || '',
    publishedDate: incomingDoc.publishedDate || '',
  });
  const unchanged = existingDoc.checksum && existingDoc.checksum.toLowerCase() === incomingChecksum.toLowerCase();

  if (unchanged) {
    return {
      status: 'unchanged',
      conflictDetected: false,
      document: {
        ...existingDoc,
        lastVerifiedDate: incomingDoc.lastVerifiedDate || existingDoc.lastVerifiedDate,
        retrievedAt: incomingDoc.retrievedAt || existingDoc.retrievedAt,
      },
      changeSummary: 'Checksum matched existing revision; lastVerifiedDate refreshed only.',
    };
  }

  const previousVersionNumber = existingDoc.version || existingDoc.versionHistory?.length || 1;
  const nextVersionNumber = previousVersionNumber + 1;
  const existingHistory = Array.isArray(existingDoc.versionHistory) ? existingDoc.versionHistory : [
    {
      version: previousVersionNumber,
      checksum: existingDoc.checksum || null,
      retrievedAt: existingDoc.retrievedAt || null,
      publishedDate: existingDoc.publishedDate || null,
      changeNote: 'Initial indexed version',
      superseded: false,
    },
  ];

  const supersededHistory = existingHistory.map((entry, idx) =>
    idx === existingHistory.length - 1 ? { ...entry, superseded: true } : entry,
  );

  const newVersionEntry = {
    version: nextVersionNumber,
    checksum: incomingChecksum,
    retrievedAt: incomingDoc.retrievedAt || new Date().toISOString(),
    publishedDate: incomingDoc.publishedDate || existingDoc.publishedDate || null,
    changeNote: incomingDoc.changeNote || 'Updated source document detected (checksum changed).',
    superseded: false,
  };

  const urlChanged =
    Boolean(existingDoc.sourceUrl && incomingDoc.sourceUrl) &&
    canonicalizeUrl(existingDoc.sourceUrl) !== canonicalizeUrl(incomingDoc.sourceUrl);
  const materialConflict = Boolean(incomingDoc.materialMetricChange) || urlChanged;

  return {
    status: materialConflict ? 'updated_with_conflict' : 'updated',
    conflictDetected: materialConflict,
    document: {
      ...existingDoc,
      ...incomingDoc,
      id: existingDoc.id,
      version: nextVersionNumber,
      checksum: incomingChecksum,
      previousChecksum: existingDoc.checksum || null,
      versionHistory: [...supersededHistory, newVersionEntry],
      freshnessStatus: materialConflict ? FRESHNESS_STATUS.CONFLICTING : FRESHNESS_STATUS.CURRENT,
      sourceUrlChanged: urlChanged,
    },
    changeSummary: materialConflict
      ? `Updated to v${nextVersionNumber}; flagged for editorial review (${urlChanged ? 'source URL changed' : 'material metric delta'}).`
      : `Updated to v${nextVersionNumber} with previous checksum preserved.`,
  };
}

/**
 * Monitors health across official source documents and expected reporting period coverage.
 */
export function assessSourceHealth(dataset, { referenceDate = dataset.asOfDate || '2026-12-25', staleAfterDays = 45 } = {}) {
  const officialDocs = dataset.documents.filter((doc) => doc.provenance === PROVENANCE.OFFICIAL);

  const documentReports = officialDocs.map((doc) => {
    const hasHttps = isSafeHttpsUrl(doc.sourceUrl);
    const hasChecksum = isValidSha256(doc.checksum);
    const ageDays = doc.lastVerifiedDate ? daysBetweenIsoDates(doc.lastVerifiedDate, referenceDate) : null;
    const isStale = ageDays !== null && ageDays > staleAfterDays;
    const isConflicting = doc.freshnessStatus === FRESHNESS_STATUS.CONFLICTING;
    const issues = [];

    if (!hasHttps) issues.push('non_https_or_invalid_url');
    if (!hasChecksum) issues.push('missing_or_invalid_checksum');
    if (ageDays === null) issues.push('missing_last_verified_date');
    if (isStale) issues.push(`stale_${ageDays}d`);
    if (isConflicting) issues.push('conflicting_source');

    let health = 'healthy';
    if (!hasHttps || isConflicting) health = 'degraded';
    else if (isStale || !hasChecksum || ageDays === null) health = 'attention';

    return {
      id: doc.id,
      title: doc.title,
      authorityId: doc.authorityId,
      sourceUrl: doc.sourceUrl,
      docType: doc.docType,
      version: doc.version || doc.versionHistory?.length || 1,
      checksumPresent: hasChecksum,
      checksum: doc.checksum || null,
      httpsValid: hasHttps,
      retrievedAt: doc.retrievedAt,
      lastVerifiedDate: doc.lastVerifiedDate,
      ageDays,
      health,
      issues,
    };
  });

  const expectedPeriods = dataset.reportingPeriods || [];
  const missingPeriodCount = expectedPeriods.filter((p) => p.status === FRESHNESS_STATUS.MISSING).length;
  const stalePeriodCount = expectedPeriods.filter((p) => p.status === FRESHNESS_STATUS.STALE).length;
  const conflictingPeriodCount = expectedPeriods.filter((p) => p.status === FRESHNESS_STATUS.CONFLICTING).length;
  const reportedPeriodCount = expectedPeriods.filter((p) => p.status === FRESHNESS_STATUS.CURRENT).length;

  const healthyDocs = documentReports.filter((r) => r.health === 'healthy').length;
  const attentionDocs = documentReports.filter((r) => r.health === 'attention').length;
  const degradedDocs = documentReports.filter((r) => r.health === 'degraded').length;
  const checksumCoveragePct = officialDocs.length
    ? Math.round((documentReports.filter((r) => r.checksumPresent).length / officialDocs.length) * 100)
    : 0;

  let overallStatus = 'healthy';
  if (degradedDocs > 0 || conflictingPeriodCount > 0) overallStatus = 'degraded';
  else if (attentionDocs > 0 || missingPeriodCount > 0 || stalePeriodCount > 0) overallStatus = 'attention';

  return {
    referenceDate,
    staleAfterDays,
    overallStatus,
    totals: {
      officialDocuments: officialDocs.length,
      healthyDocuments: healthyDocs,
      attentionDocuments: attentionDocs,
      degradedDocuments: degradedDocs,
      checksumCoveragePct,
      expectedPeriods: expectedPeriods.length,
      reportedPeriods: reportedPeriodCount,
      missingPeriods: missingPeriodCount,
      stalePeriods: stalePeriodCount,
      conflictingPeriods: conflictingPeriodCount,
    },
    documents: documentReports,
    duplicates: {
      documents: detectDuplicates(dataset.documents, 'document'),
      disclosures: detectDuplicates(dataset.performanceDisclosures, 'performanceDisclosure'),
      community: detectDuplicates(dataset.communityObservations, 'communityObservation'),
    },
  };
}

/**
 * Reconciles contract targets, monthly disclosures, and inspection observations.
 * Produces neutral derived comparisons with preserved units — NEVER a pass/fail verdict.
 */
export function reconcileDisclosures(dataset, { staleAfterDays = 45 } = {}) {
  const referenceDate = dataset.asOfDate || '2026-12-25';
  const docsById = indexById(dataset.documents);
  const contractsById = indexById(dataset.contracts);
  const disclosuresByKey = new Map();
  const inspectionsByKey = new Map();

  for (const d of dataset.performanceDisclosures) {
    disclosuresByKey.set(`${d.contractId}|${d.reportingPeriodId}`, d);
  }
  for (const ins of dataset.inspectionFindings) {
    const key = `${ins.contractId}|${ins.reportingPeriodId}`;
    const list = inspectionsByKey.get(key) || [];
    list.push(ins);
    inspectionsByKey.set(key, list);
  }

  const comparisons = [];

  for (const period of dataset.reportingPeriods) {
    const contract = contractsById.get(period.contractId);
    if (!contract) continue;
    const key = `${period.contractId}|${period.periodId}`;
    const disclosure = disclosuresByKey.get(key) || null;
    const inspections = inspectionsByKey.get(key) || [];
    const primaryInspection = inspections[0] || null;
    const disclosureDoc = disclosure ? docsById.get(disclosure.documentId) : null;

    for (const target of contract.serviceTargets) {
      const disclosedMetric = disclosure?.metrics?.find((m) => m.metric === target.metric) || null;
      const inspectionMetric = primaryInspection?.observedMetrics?.find((m) => m.metric === target.metric) || null;

      const unitsMatchDisclosure = disclosedMetric && disclosedMetric.unit === target.unit;
      const unitsMatchInspection = inspectionMetric && inspectionMetric.unit === target.unit;

      const disclosureDelta =
        unitsMatchDisclosure && disclosedMetric.value !== null
          ? Number((disclosedMetric.value - target.value).toFixed(2))
          : null;

      const inspectionGap =
        unitsMatchDisclosure &&
        unitsMatchInspection &&
        disclosedMetric.value !== null &&
        inspectionMetric.value !== null
          ? Number((inspectionMetric.value - disclosedMetric.value).toFixed(2))
          : null;

      const hasConflict =
        Boolean(disclosure?.hasConflict) ||
        period.status === FRESHNESS_STATUS.CONFLICTING ||
        (inspectionGap !== null && Math.abs(inspectionGap) > (target.conflictTolerance ?? 5));

      const status = computeFreshnessStatus({
        hasValue: Boolean(disclosedMetric && disclosedMetric.value !== null),
        hasConflict,
        isVerified: Boolean(disclosureDoc?.lastVerifiedDate),
        lastVerifiedDate: disclosure?.lastVerifiedDate || disclosureDoc?.lastVerifiedDate || null,
        referenceDate,
        staleAfterDays,
      });

      comparisons.push({
        id: `cmp-${contract.id}-${period.periodId}-${target.metric.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        provenance: PROVENANCE.DERIVED,
        contractId: contract.id,
        assetId: contract.assetId,
        authorityId: contract.authorityId,
        locationId: contract.locationId,
        reportingPeriodId: period.periodId,
        metric: target.metric,
        targetValue: target.value,
        targetUnit: target.unit,
        disclosedValue: disclosedMetric ? disclosedMetric.value : null,
        disclosedUnit: disclosedMetric ? disclosedMetric.unit : target.unit,
        inspectionValue: inspectionMetric ? inspectionMetric.value : null,
        inspectionUnit: inspectionMetric ? inspectionMetric.unit : null,
        unitMismatch: Boolean(
          (disclosedMetric && disclosedMetric.unit !== target.unit) ||
            (inspectionMetric && inspectionMetric.unit !== target.unit),
        ),
        deltaFromTarget: disclosureDelta,
        disclosureVsInspectionDelta: inspectionGap,
        status,
        disclosureDocumentId: disclosure?.documentId || null,
        inspectionDocumentId: primaryInspection?.documentId || null,
        sourceUrl: disclosureDoc?.sourceUrl || contract.sourceUrl || null,
        lastVerifiedDate: disclosure?.lastVerifiedDate || disclosureDoc?.lastVerifiedDate || period.lastCheckedDate || null,
        checksum: disclosureDoc?.checksum || null,
        note: hasConflict
          ? 'Difference between official disclosure and inspection record flagged for editorial review; no compliance verdict issued.'
          : status === FRESHNESS_STATUS.MISSING
            ? 'No monthly disclosure indexed for this reporting period.'
            : 'Derived arithmetic comparison preserving source units; verify against official filings.',
      });
    }
  }

  return comparisons;
}
