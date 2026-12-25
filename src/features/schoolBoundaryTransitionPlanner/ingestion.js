/**
 * Pure-JS FIPS 180-4 SHA-256 checksum engine, ingestion validation,
 * duplicate detection, versioned source updates, and source-health monitoring
 * for the School Boundary Change Notice & Family Transition Planner (#5634).
 *
 * Works identically in browser, SSR, and Vitest without Node built-ins.
 */

import {
  ASSET_TYPES,
  AUTHORITY_TYPES,
  DEFAULT_STALE_AFTER_DAYS,
  DOCUMENT_TYPES,
  EDITORIAL_STATUSES,
  MAPPING_CHANGE_TYPES,
  NOTICE_CHANGE_TYPES,
  NOTICE_STATUSES,
  PROVENANCE_TYPES,
  REPORTING_PERIOD_STATUSES,
  SCHOOL_STAGES,
  SHA256_HEX_REGEX,
  buildJurisdictionKey,
  computeDataState,
  daysSince,
  findForbiddenVerdictKeys,
  findForbiddenVerdictPhrases,
  isValidAcademicYear,
  isValidHttpsUrl,
  isValidIsoDate,
  isValidIsoTimestamp,
} from './models.js';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value, bits) {
  return (value >>> bits) | (value << (32 - bits));
}

function encodeUtf8(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i += 1) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

/**
 * Pure-JS FIPS 180-4 SHA-256 returning lowercase 64-char hex digest.
 */
export function sha256Hex(input) {
  const bytes = input instanceof Uint8Array ? input : encodeUtf8(String(input ?? ''));
  const bitLen = bytes.length * 8;
  const totalLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(totalLen - 8, highBits, false);
  view.setUint32(totalLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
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

/**
 * Compute deterministic canonical JSON digest for an official document extract.
 */
export function computeDocumentChecksum(doc) {
  const payload = JSON.stringify({
    orderNumber: doc?.orderNumber || '',
    title: doc?.title || '',
    docType: doc?.docType || '',
    sourceUrl: canonicalizeUrl(doc?.sourceUrl || ''),
    issuedDate: doc?.issuedDate || '',
    effectiveAcademicYear: doc?.effectiveAcademicYear || '',
    extractSummary: doc?.extractSummary || '',
    affectedLocationIds: [...(doc?.affectedLocationIds || [])].sort(),
    affectedSchoolIds: [...(doc?.affectedSchoolIds || [])].sort(),
  });
  return sha256Hex(payload);
}

/**
 * Seal a document record with checksum and initial versionHistory entry.
 */
export function sealDocument(doc) {
  if (doc.checksumUnavailableReason && !doc.checksum) {
    return {
      ...doc,
      checksum: null,
      checksumAlgorithm: null,
      version: doc.version || '1.0',
      versionHistory:
        Array.isArray(doc.versionHistory) && doc.versionHistory.length > 0
          ? doc.versionHistory
          : [
              {
                version: doc.version || '1.0',
                checksum: null,
                checksumUnavailableReason: doc.checksumUnavailableReason,
                sourceUrl: doc.sourceUrl,
                retrievedAt: doc.retrievedAt,
                lastVerifiedDate: doc.lastVerifiedDate,
                superseded: false,
                changeNote: 'Initial record indexed without machine-readable file checksum.',
              },
            ],
    };
  }

  const checksum = doc.checksum || computeDocumentChecksum(doc);
  const version = doc.version || '1.0';
  return {
    ...doc,
    checksum,
    checksumAlgorithm: 'SHA-256',
    version,
    versionHistory:
      Array.isArray(doc.versionHistory) && doc.versionHistory.length > 0
        ? doc.versionHistory
        : [
            {
              version,
              checksum,
              sourceUrl: doc.sourceUrl,
              retrievedAt: doc.retrievedAt,
              lastVerifiedDate: doc.lastVerifiedDate,
              superseded: false,
              changeNote: 'Initial verified snapshot.',
            },
          ],
  };
}

/**
 * Normalize URL for duplicate detection (strip fragment, trailing slash, lowercase host).
 */
export function canonicalizeUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '';
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = '';
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol}//${host}${pathname}${parsed.search}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

/**
 * Validate a single normalized entity record during ingestion.
 */
export function validateIngestionRecord(entityType, record, context = {}) {
  const errors = [];
  const warnings = [];

  if (!record || typeof record !== 'object') {
    return { valid: false, errors: ['Record must be a non-null object.'], warnings };
  }

  if (!record.id || typeof record.id !== 'string' || !record.id.trim()) {
    errors.push('Missing required string id.');
  }

  const forbiddenKeys = findForbiddenVerdictKeys(record);
  if (forbiddenKeys.length > 0) {
    errors.push(`Forbidden entitlement/verdict key(s) detected: ${forbiddenKeys.join(', ')}.`);
  }

  for (const field of ['summary', 'title', 'extractSummary', 'notes', 'description', 'changeNote']) {
    if (typeof record[field] === 'string') {
      const hits = findForbiddenVerdictPhrases(record[field]);
      if (hits.length > 0) {
        errors.push(`Field "${field}" contains prohibited entitlement/verdict wording.`);
      }
    }
  }

  if (record.provenance !== undefined && !PROVENANCE_TYPES.includes(record.provenance)) {
    errors.push(`Invalid provenance "${record.provenance}".`);
  }

  switch (entityType) {
    case 'authorities': {
      if (!record.name) errors.push('Authority name is required.');
      if (!AUTHORITY_TYPES.includes(record.authorityType)) {
        errors.push(`Invalid authorityType "${record.authorityType}".`);
      }
      if (!isValidHttpsUrl(record.portalUrl)) {
        errors.push('Authority portalUrl must be a valid HTTPS URL.');
      }
      if (!isValidIsoDate(record.lastVerifiedDate)) {
        errors.push('Authority lastVerifiedDate must be a valid YYYY-MM-DD date.');
      }
      break;
    }

    case 'locations': {
      if (!record.stateCode || !record.district || !record.block || !record.ward) {
        errors.push('Location requires stateCode, district, block, and ward.');
      }
      const expectedKey = buildJurisdictionKey(record);
      if (record.jurisdictionKey !== expectedKey) {
        errors.push(`jurisdictionKey "${record.jurisdictionKey}" does not match "${expectedKey}".`);
      }
      if (context.authorityIds && !context.authorityIds.has(record.authorityId)) {
        errors.push(`Unknown authorityId "${record.authorityId}".`);
      }
      break;
    }

    case 'assets': {
      if (!record.name) errors.push('Asset/programme name is required.');
      if (!ASSET_TYPES.includes(record.assetType)) {
        errors.push(`Invalid assetType "${record.assetType}".`);
      }
      if (record.assetType === 'government_school' && !SCHOOL_STAGES.includes(record.schoolStage)) {
        errors.push(`Invalid schoolStage "${record.schoolStage}".`);
      }
      if (context.authorityIds && !context.authorityIds.has(record.authorityId)) {
        errors.push(`Unknown authorityId "${record.authorityId}".`);
      }
      if (context.locationIds && !context.locationIds.has(record.locationId)) {
        errors.push(`Unknown locationId "${record.locationId}".`);
      }
      if (record.sourceUrl && !isValidHttpsUrl(record.sourceUrl)) {
        errors.push('Asset sourceUrl must be HTTPS.');
      }
      break;
    }

    case 'reportingPeriods': {
      if (!isValidAcademicYear(record.academicYear)) {
        errors.push(`Invalid academicYear "${record.academicYear}". Expected YYYY-YY.`);
      }
      if (!isValidIsoDate(record.startDate) || !isValidIsoDate(record.endDate)) {
        errors.push('Reporting period startDate and endDate must be valid YYYY-MM-DD dates.');
      } else if (record.startDate >= record.endDate) {
        errors.push('Reporting period startDate must precede endDate.');
      }
      if (!REPORTING_PERIOD_STATUSES.includes(record.status)) {
        errors.push(`Invalid reporting period status "${record.status}".`);
      }
      break;
    }

    case 'documents': {
      if (!record.title) errors.push('Document title is required.');
      if (!DOCUMENT_TYPES.includes(record.docType)) {
        errors.push(`Invalid docType "${record.docType}".`);
      }
      if (record.provenance === 'official') {
        if (!isValidHttpsUrl(record.sourceUrl)) {
          errors.push('Official document sourceUrl must be a valid HTTPS URL.');
        }
        if (!isValidIsoTimestamp(record.retrievedAt)) {
          errors.push('Official document retrievedAt must be a valid ISO timestamp.');
        }
        if (!isValidIsoDate(record.lastVerifiedDate)) {
          errors.push('Official document lastVerifiedDate must be a valid YYYY-MM-DD date.');
        }
        if (record.checksum) {
          if (!SHA256_HEX_REGEX.test(record.checksum)) {
            errors.push('Document checksum must be a 64-character lowercase SHA-256 hex digest.');
          }
        } else if (!record.checksumUnavailableReason) {
          errors.push('Document without checksum must include checksumUnavailableReason.');
        } else {
          warnings.push(`Checksum unavailable for ${record.id}: ${record.checksumUnavailableReason}`);
        }
      }
      if (record.effectiveAcademicYear && !isValidAcademicYear(record.effectiveAcademicYear)) {
        errors.push(`Invalid effectiveAcademicYear "${record.effectiveAcademicYear}".`);
      }
      if (context.authorityIds && !context.authorityIds.has(record.authorityId)) {
        errors.push(`Unknown authorityId "${record.authorityId}".`);
      }
      break;
    }

    case 'boundaryNotices': {
      if (!record.title || !record.orderNumber) {
        errors.push('Boundary notice requires title and orderNumber.');
      }
      if (!NOTICE_CHANGE_TYPES.includes(record.changeType)) {
        errors.push(`Invalid changeType "${record.changeType}".`);
      }
      if (!NOTICE_STATUSES.includes(record.status)) {
        errors.push(`Invalid notice status "${record.status}".`);
      }
      if (record.provenance !== 'official') {
        errors.push('Boundary notice records must have provenance "official".');
      }
      if (!isValidAcademicYear(record.effectiveAcademicYear)) {
        errors.push(`Invalid effectiveAcademicYear "${record.effectiveAcademicYear}".`);
      }
      if (!isValidIsoDate(record.lastVerifiedDate)) {
        errors.push('Boundary notice lastVerifiedDate must be a valid YYYY-MM-DD date.');
      }
      if (context.authorityIds && !context.authorityIds.has(record.authorityId)) {
        errors.push(`Unknown authorityId "${record.authorityId}".`);
      }
      if (context.periodIds && !context.periodIds.has(record.reportingPeriodId)) {
        errors.push(`Unknown reportingPeriodId "${record.reportingPeriodId}".`);
      }
      if (context.documentIds && record.officialDocumentIds) {
        for (const docId of record.officialDocumentIds) {
          if (!context.documentIds.has(docId)) {
            errors.push(`Boundary notice references unknown document "${docId}".`);
          }
        }
      }
      break;
    }

    case 'schoolMappings': {
      if (!MAPPING_CHANGE_TYPES.includes(record.changeType)) {
        errors.push(`Invalid mapping changeType "${record.changeType}".`);
      }
      if (context.noticeIds && !context.noticeIds.has(record.noticeId)) {
        errors.push(`Unknown noticeId "${record.noticeId}".`);
      }
      if (context.assetIds && !context.assetIds.has(record.schoolId)) {
        errors.push(`Unknown schoolId "${record.schoolId}".`);
      }
      if (context.locationIds && !context.locationIds.has(record.locationId)) {
        errors.push(`Unknown locationId "${record.locationId}".`);
      }
      break;
    }

    case 'enquiryContacts': {
      if (!record.officeName || !record.roleTitle) {
        errors.push('Enquiry contact requires officeName and roleTitle.');
      }
      if (record.portalUrl && !isValidHttpsUrl(record.portalUrl)) {
        errors.push('Enquiry contact portalUrl must be HTTPS.');
      }
      if (context.authorityIds && !context.authorityIds.has(record.authorityId)) {
        errors.push(`Unknown authorityId "${record.authorityId}".`);
      }
      break;
    }

    case 'communityObservations': {
      if (record.provenance !== 'community') {
        errors.push('Community observation must have provenance "community".');
      }
      if (record.verifiedOfficial === true) {
        errors.push('Community observation cannot set verifiedOfficial=true.');
      }
      if (!record.note || record.note.trim().length < 5) {
        errors.push('Community observation requires a non-empty note (min 5 chars).');
      }
      break;
    }

    case 'editorialReviews': {
      if (!EDITORIAL_STATUSES.includes(record.status)) {
        errors.push(`Invalid editorial status "${record.status}".`);
      }
      if (!record.targetId || !record.reason) {
        errors.push('Editorial review requires targetId and reason.');
      }
      break;
    }

    default:
      errors.push(`Unknown entityType "${entityType}".`);
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Validate referential and schema integrity across the entire normalized dataset.
 */
export function validateDatasetIntegrity(dataset) {
  const errors = [];
  const warnings = [];

  if (!dataset || typeof dataset !== 'object') {
    return { valid: false, errors: ['Dataset must be an object.'], warnings, counts: {} };
  }

  const context = {
    authorityIds: new Set((dataset.authorities || []).map((r) => r.id)),
    locationIds: new Set((dataset.locations || []).map((r) => r.id)),
    assetIds: new Set((dataset.assets || []).map((r) => r.id)),
    periodIds: new Set((dataset.reportingPeriods || []).map((r) => r.id)),
    documentIds: new Set((dataset.documents || []).map((r) => r.id)),
    noticeIds: new Set((dataset.boundaryNotices || []).map((r) => r.id)),
  };

  const collections = [
    'authorities',
    'locations',
    'assets',
    'reportingPeriods',
    'documents',
    'boundaryNotices',
    'schoolMappings',
    'enquiryContacts',
    'communityObservations',
    'editorialReviews',
  ];

  const counts = {};
  for (const name of collections) {
    const items = Array.isArray(dataset[name]) ? dataset[name] : [];
    counts[name] = items.length;
    for (const item of items) {
      const result = validateIngestionRecord(name, item, context);
      for (const err of result.errors) {
        errors.push(`[${name}:${item?.id || 'unknown'}] ${err}`);
      }
      for (const warn of result.warnings) {
        warnings.push(`[${name}:${item?.id || 'unknown'}] ${warn}`);
      }
    }
  }

  const duplicates = detectDuplicates(dataset);
  if (duplicates.length > 0) {
    for (const dup of duplicates) {
      if (dup.severity === 'error') {
        errors.push(`[duplicate:${dup.type}] ${dup.message}`);
      } else {
        warnings.push(`[duplicate:${dup.type}] ${dup.message}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    duplicates,
    counts,
  };
}

/**
 * Detect exact ID duplicates, SHA-256 checksum collisions, and canonical
 * URL + academic year / order number composite collisions.
 */
export function detectDuplicates(dataset) {
  const findings = [];
  const checkUniqueIds = (name, items) => {
    const seen = new Set();
    for (const item of items || []) {
      if (seen.has(item.id)) {
        findings.push({
          type: 'duplicate_id',
          severity: 'error',
          collection: name,
          ids: [item.id],
          message: `Duplicate id "${item.id}" in ${name}.`,
        });
      }
      seen.add(item.id);
    }
  };

  for (const name of [
    'authorities',
    'locations',
    'assets',
    'reportingPeriods',
    'documents',
    'boundaryNotices',
    'schoolMappings',
    'enquiryContacts',
    'communityObservations',
    'editorialReviews',
  ]) {
    checkUniqueIds(name, dataset?.[name]);
  }

  const checksumMap = new Map();
  const compositeMap = new Map();
  for (const doc of dataset?.documents || []) {
    if (doc.checksum) {
      if (checksumMap.has(doc.checksum)) {
        findings.push({
          type: 'checksum_collision',
          severity: 'error',
          collection: 'documents',
          ids: [checksumMap.get(doc.checksum), doc.id],
          message: `Documents "${checksumMap.get(doc.checksum)}" and "${doc.id}" share SHA-256 checksum ${doc.checksum.slice(0, 12)}….`,
        });
      } else {
        checksumMap.set(doc.checksum, doc.id);
      }
    }
    const urlKey = `${canonicalizeUrl(doc.sourceUrl)}|${doc.orderNumber || ''}|${doc.effectiveAcademicYear || ''}|${doc.docType || ''}`;
    if (compositeMap.has(urlKey)) {
      findings.push({
        type: 'url_order_composite_collision',
        severity: 'warning',
        collection: 'documents',
        ids: [compositeMap.get(urlKey), doc.id],
        message: `Documents "${compositeMap.get(urlKey)}" and "${doc.id}" share canonical URL, order number, and academic year.`,
      });
    } else {
      compositeMap.set(urlKey, doc.id);
    }
  }

  const noticeKeyMap = new Map();
  for (const notice of dataset?.boundaryNotices || []) {
    const key = `${notice.authorityId}|${notice.orderNumber}|${notice.effectiveAcademicYear}`;
    if (noticeKeyMap.has(key)) {
      findings.push({
        type: 'notice_order_year_collision',
        severity: 'warning',
        collection: 'boundaryNotices',
        ids: [noticeKeyMap.get(key), notice.id],
        message: `Notices "${noticeKeyMap.get(key)}" and "${notice.id}" share authority, order number, and effective academic year.`,
      });
    } else {
      noticeKeyMap.set(key, notice.id);
    }
  }

  return findings;
}

/**
 * Apply an incoming update to an existing official document while preserving
 * immutable version history, prior checksums, and conflict detection.
 */
export function applySourceUpdate(existingDoc, incomingDoc, options = {}) {
  const { updateTimestamp = new Date().toISOString() } = options;
  if (!existingDoc || !incomingDoc) {
    throw new Error('applySourceUpdate requires both existingDoc and incomingDoc.');
  }

  const verifiedDate = incomingDoc.lastVerifiedDate || updateTimestamp.slice(0, 10);
  const incomingChecksum = incomingDoc.checksumUnavailableReason && !incomingDoc.checksum
    ? null
    : incomingDoc.checksum || computeDocumentChecksum({ ...existingDoc, ...incomingDoc });

  const prevHistory = Array.isArray(existingDoc.versionHistory) ? existingDoc.versionHistory : [];

  // Identical checksum: refresh verification date only, preserve version
  if (incomingChecksum && existingDoc.checksum === incomingChecksum) {
    const urlChanged =
      canonicalizeUrl(existingDoc.sourceUrl) !==
      canonicalizeUrl(incomingDoc.sourceUrl || existingDoc.sourceUrl);
    return {
      status: urlChanged ? 'updated_with_conflict' : 'unchanged_reverified',
      conflictFlags: urlChanged ? ['source_url_changed_same_checksum'] : [],
      document: {
        ...existingDoc,
        sourceUrl: incomingDoc.sourceUrl || existingDoc.sourceUrl,
        retrievedAt: incomingDoc.retrievedAt || updateTimestamp,
        lastVerifiedDate: verifiedDate,
        hasConflict: urlChanged ? true : Boolean(existingDoc.hasConflict),
        conflictNotes: urlChanged
          ? [...(existingDoc.conflictNotes || []), 'Official source URL changed while checksum stayed identical.']
          : existingDoc.conflictNotes || [],
        versionHistory: prevHistory,
      },
    };
  }

  // Changed checksum or new snapshot: increment minor version and supersede previous entries
  const [majorStr, minorStr] = String(existingDoc.version || '1.0').split('.');
  const nextVersion = `${Number(majorStr) || 1}.${(Number(minorStr) || 0) + 1}`;
  const conflictFlags = [];

  if (
    incomingDoc.sourceUrl &&
    canonicalizeUrl(existingDoc.sourceUrl) !== canonicalizeUrl(incomingDoc.sourceUrl)
  ) {
    conflictFlags.push('source_url_changed');
  }
  if (
    incomingDoc.effectiveAcademicYear &&
    existingDoc.effectiveAcademicYear &&
    incomingDoc.effectiveAcademicYear !== existingDoc.effectiveAcademicYear
  ) {
    conflictFlags.push('effective_academic_year_changed');
  }

  const prevSchools = [...(existingDoc.affectedSchoolIds || [])].sort().join(',');
  const nextSchools = [...(incomingDoc.affectedSchoolIds || existingDoc.affectedSchoolIds || [])]
    .sort()
    .join(',');
  if (prevSchools !== nextSchools) {
    conflictFlags.push('affected_school_list_changed');
  }

  const supersededHistory = prevHistory.map((entry) => ({
    ...entry,
    superseded: true,
  }));

  const newEntry = {
    version: nextVersion,
    checksum: incomingChecksum,
    previousChecksum: existingDoc.checksum || null,
    ...(incomingDoc.checksumUnavailableReason ? { checksumUnavailableReason: incomingDoc.checksumUnavailableReason } : {}),
    sourceUrl: incomingDoc.sourceUrl || existingDoc.sourceUrl,
    retrievedAt: incomingDoc.retrievedAt || updateTimestamp,
    lastVerifiedDate: verifiedDate,
    superseded: false,
    changeNote:
      incomingDoc.changeNote ||
      (conflictFlags.length > 0
        ? `Updated snapshot with material change(s): ${conflictFlags.join(', ')}.`
        : 'Updated snapshot checksum.'),
  };

  const hasConflict = conflictFlags.length > 0 || Boolean(existingDoc.hasConflict);
  return {
    status: conflictFlags.length > 0 ? 'updated_with_conflict' : 'updated_new_version',
    conflictFlags,
    document: {
      ...existingDoc,
      ...incomingDoc,
      id: existingDoc.id,
      version: nextVersion,
      checksum: incomingChecksum,
      checksumAlgorithm: incomingChecksum ? 'SHA-256' : null,
      previousChecksum: existingDoc.checksum || null,
      retrievedAt: incomingDoc.retrievedAt || updateTimestamp,
      lastVerifiedDate: verifiedDate,
      hasConflict,
      conflictNotes:
        conflictFlags.length > 0
          ? [
              ...(existingDoc.conflictNotes || []),
              `Version ${nextVersion} flagged: ${conflictFlags.join(', ')}.`,
            ]
          : existingDoc.conflictNotes || [],
      versionHistory: [...supersededHistory, newEntry],
    },
  };
}

/**
 * Assess source-health metrics across all official documents and authorities.
 */
export function assessSourceHealth(dataset, options = {}) {
  const {
    referenceDate = new Date().toISOString().slice(0, 10),
    staleAfterDays = DEFAULT_STALE_AFTER_DAYS,
  } = options;

  const docs = Array.isArray(dataset?.documents) ? dataset.documents : [];
  const notices = Array.isArray(dataset?.boundaryNotices) ? dataset.boundaryNotices : [];

  const documentChecks = docs.map((doc) => {
    const state = computeDataState(doc, { referenceDate, staleAfterDays });
    const ageDays = daysSince(doc.lastVerifiedDate, referenceDate);
    const issues = [];
    if (!isValidHttpsUrl(doc.sourceUrl)) issues.push('invalid_or_non_https_url');
    if (!doc.checksum) issues.push('missing_checksum');
    if (ageDays === null) issues.push('missing_verified_date');
    else if (ageDays > staleAfterDays) issues.push('stale_verification');
    if (doc.hasConflict) issues.push('conflicting_version_or_order');
    if (doc.missingFields?.length > 0) issues.push('incomplete_extract');

    let health = 'healthy';
    if (issues.includes('invalid_or_non_https_url') || issues.includes('conflicting_version_or_order')) {
      health = 'attention_required';
    } else if (
      issues.includes('stale_verification') ||
      issues.includes('missing_checksum') ||
      issues.includes('incomplete_extract') ||
      issues.includes('missing_verified_date')
    ) {
      health = 'degraded';
    }

    return {
      documentId: doc.id,
      orderNumber: doc.orderNumber,
      title: doc.title,
      authorityId: doc.authorityId,
      sourceUrl: doc.sourceUrl,
      lastVerifiedDate: doc.lastVerifiedDate,
      ageDays,
      version: doc.version,
      checksumPrefix: doc.checksum ? doc.checksum.slice(0, 12) : null,
      checksumUnavailableReason: doc.checksumUnavailableReason || null,
      state,
      health,
      issues,
      versionCount: Array.isArray(doc.versionHistory) ? doc.versionHistory.length : 0,
    };
  });

  const summary = {
    referenceDate,
    staleAfterDays,
    totalDocuments: documentChecks.length,
    healthyCount: documentChecks.filter((d) => d.health === 'healthy').length,
    degradedCount: documentChecks.filter((d) => d.health === 'degraded').length,
    attentionRequiredCount: documentChecks.filter((d) => d.health === 'attention_required').length,
    missingChecksumCount: documentChecks.filter((d) => d.issues.includes('missing_checksum')).length,
    staleCount: documentChecks.filter((d) => d.issues.includes('stale_verification')).length,
    conflictingNoticeCount: notices.filter(
      (n) => n.hasConflict || (n.conflictIds && n.conflictIds.length > 0)
    ).length,
    documents: documentChecks,
  };

  return summary;
}
