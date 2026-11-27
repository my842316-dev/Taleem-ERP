export interface UpsertHandlers {
  getExists: () => Promise<boolean>;
  createDoc: () => Promise<void>;
  updateDoc: () => Promise<void>;
}

function getErrorCode(err: unknown): string | undefined {
  return (err as { code?: string } | null)?.code;
}

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function isFirestoreTimestampLike(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  const candidate = val as { toDate?: unknown; seconds?: unknown; nanoseconds?: unknown };
  if (typeof candidate.toDate === 'function') return true;
  return typeof candidate.seconds === 'number' && typeof candidate.nanoseconds === 'number';
}

export function buildExistingDocSetPayload(
  createPayload: Record<string, unknown>,
  existingData: Record<string, unknown> | undefined,
  currentUserUid: string | undefined,
  serverTimestampSentinel: unknown
): Record<string, unknown> {
  if (!existingData) {
    return {
      ...createPayload,
      createdAt: serverTimestampSentinel,
      updatedAt: serverTimestampSentinel,
    };
  }

  const next: Record<string, unknown> = {
    ...createPayload,
    createdAt: isFirestoreTimestampLike(existingData.createdAt)
      ? existingData.createdAt
      : serverTimestampSentinel,
    updatedAt: serverTimestampSentinel,
  };

  if (
    typeof existingData.ownerUid === 'string' &&
    existingData.ownerUid.length >= 1 &&
    existingData.ownerUid.length <= 128
  ) {
    next.ownerUid = existingData.ownerUid;
  }

  if (
    'ownerEmail' in createPayload &&
    typeof existingData.ownerEmail === 'string' &&
    existingData.ownerEmail.trim().length >= 3 &&
    existingData.ownerEmail.trim().length <= 160
  ) {
    next.ownerEmail = existingData.ownerEmail;
  }

  if (
    currentUserUid &&
    typeof existingData.ownerUid === 'string' &&
    existingData.ownerUid.length >= 1 &&
    existingData.ownerUid !== currentUserUid &&
    Array.isArray(existingData.allowedEmails) &&
    existingData.allowedEmails.length >= 1
  ) {
    next.allowedEmails = existingData.allowedEmails;
  }

  return next;
}

export function buildExistingDocUpdatePayload(
  updatePayload: Record<string, unknown>,
  existingData: Record<string, unknown> | undefined,
  currentUserUid: string | undefined,
  serverTimestampSentinel: unknown
): Record<string, unknown> {
  const next: Record<string, unknown> = {
    ...updatePayload,
    updatedAt: serverTimestampSentinel,
  };

  if (
    existingData &&
    currentUserUid &&
    typeof existingData.ownerUid === 'string' &&
    existingData.ownerUid.length >= 1 &&
    existingData.ownerUid !== currentUserUid
  ) {
    delete next.allowedEmails;
  }

  return next;
}

function checkStr(val: unknown, minLen: number, maxLen: number): boolean {
  return typeof val === 'string' && val.length >= minLen && val.length <= maxLen;
}

function checkBoundedStrList(val: unknown, minItems: number, maxItems: number, maxItemLen: number): boolean {
  if (!Array.isArray(val) || val.length < minItems || val.length > maxItems) return false;
  return val.length === 0 || (typeof val[0] === 'string' && val[0].length <= maxItemLen);
}

const PROFILE_KEYS = [
  'name',
  'tagline',
  'address',
  'phone',
  'email',
  'principalName',
  'logoDataUrl',
] as const;

const PRINCIPAL_KEYS = ['username', 'password', 'email', 'recoveryCode'] as const;

const INSTITUTE_REQUIRED_KEYS = [
  'id',
  'ownerUid',
  'ownerEmail',
  'allowedEmails',
  'profile',
  'principal',
  'classes',
  'sections',
  'subjects',
  'terms',
  'defaultMonthlyFee',
  'sessions',
] as const;

const INSTITUTE_OPTIONAL_KEYS = ['currency', 'instituteType', 'createdAt', 'updatedAt'] as const;

export function findInstitutePayloadViolations(
  mergedIncoming: Record<string, unknown>,
  expectedId: string
): string[] {
  const issues: string[] = [];
  const topKeys = Object.keys(mergedIncoming);
  for (const req of INSTITUTE_REQUIRED_KEYS) {
    if (!(req in mergedIncoming)) issues.push(`missing:${req}`);
  }
  const allowedTop = new Set<string>([...INSTITUTE_REQUIRED_KEYS, ...INSTITUTE_OPTIONAL_KEYS]);
  for (const k of topKeys) {
    if (!allowedTop.has(k)) issues.push(`extra:${k}`);
  }

  if (mergedIncoming.id !== expectedId) issues.push('id!=expected');
  if (!checkStr(mergedIncoming.ownerUid, 1, 128)) issues.push('ownerUid');
  if (!checkStr(mergedIncoming.ownerEmail, 3, 160)) issues.push('ownerEmail');

  const ae = mergedIncoming.allowedEmails;
  if (
    !Array.isArray(ae) ||
    ae.length < 1 ||
    ae.length > 30 ||
    typeof ae[0] !== 'string' ||
    ae[0].length < 3 ||
    ae[0].length > 160
  ) {
    issues.push('allowedEmails');
  }

  const p = mergedIncoming.profile as Record<string, unknown> | undefined;
  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    issues.push('profile');
  } else {
    for (const k of PROFILE_KEYS) {
      if (!(k in p)) issues.push(`profile.missing:${k}`);
    }
    for (const k of Object.keys(p)) {
      if (!(PROFILE_KEYS as readonly string[]).includes(k)) issues.push(`profile.extra:${k}`);
    }
    if (!checkStr(p.name, 1, 120)) issues.push('profile.name');
    if (!checkStr(p.tagline, 0, 200)) issues.push('profile.tagline');
    if (!checkStr(p.address, 0, 300)) issues.push('profile.address');
    if (!checkStr(p.phone, 0, 40)) issues.push('profile.phone');
    if (!checkStr(p.email, 0, 160)) issues.push('profile.email');
    if (!checkStr(p.principalName, 1, 120)) issues.push('profile.principalName');
    if (!checkStr(p.logoDataUrl, 0, 350000)) issues.push('profile.logoDataUrl');
  }

  const pr = mergedIncoming.principal as Record<string, unknown> | undefined;
  if (!pr || typeof pr !== 'object' || Array.isArray(pr)) {
    issues.push('principal');
  } else {
    for (const k of PRINCIPAL_KEYS) {
      if (!(k in pr)) issues.push(`principal.missing:${k}`);
    }
    for (const k of Object.keys(pr)) {
      if (!(PRINCIPAL_KEYS as readonly string[]).includes(k)) issues.push(`principal.extra:${k}`);
    }
    if (!checkStr(pr.username, 1, 80)) issues.push('principal.username');
    if (!checkStr(pr.password, 1, 120)) issues.push('principal.password');
    if (!checkStr(pr.email, 0, 160)) issues.push('principal.email');
    if (!checkStr(pr.recoveryCode, 1, 60)) issues.push('principal.recoveryCode');
  }

  if (!checkBoundedStrList(mergedIncoming.classes, 1, 50, 60)) issues.push('classes');
  if (!checkBoundedStrList(mergedIncoming.sections, 1, 30, 40)) issues.push('sections');
  if (!checkBoundedStrList(mergedIncoming.subjects, 1, 50, 120)) issues.push('subjects');
  if (!checkBoundedStrList(mergedIncoming.terms, 1, 30, 80)) issues.push('terms');

  const fee = mergedIncoming.defaultMonthlyFee;
  if (typeof fee !== 'number' || !Number.isFinite(fee) || fee < 0 || fee > 10000000) {
    issues.push('defaultMonthlyFee');
  }

  if ('currency' in mergedIncoming && !checkStr(mergedIncoming.currency, 1, 12)) {
    issues.push('currency');
  }
  if ('instituteType' in mergedIncoming && !checkStr(mergedIncoming.instituteType, 1, 40)) {
    issues.push('instituteType');
  }

  const sess = mergedIncoming.sessions;
  if (
    !Array.isArray(sess) ||
    sess.length < 1 ||
    sess.length > 20 ||
    !sess[0] ||
    typeof sess[0] !== 'object'
  ) {
    issues.push('sessions');
  }

  return issues;
}

export function summarizeSchemaMismatch(
  existingData: Record<string, unknown> | undefined,
  expectedId: string | undefined,
  currentUserUid: string | undefined,
  allowedKeys?: string[],
  incomingPayload?: Record<string, unknown>,
  currentUserEmail?: string | null
): string {
  if (!existingData) {
    return '[diag exists=false]';
  }
  const keys = Object.keys(existingData).sort();
  const hasCreatedAt = 'createdAt' in existingData;
  const createdAtIsTs = isFirestoreTimestampLike(existingData.createdAt);
  const uidMatch =
    typeof existingData.ownerUid === 'string' &&
    Boolean(currentUserUid) &&
    existingData.ownerUid === currentUserUid;
  const idMatch = expectedId !== undefined ? existingData.id === expectedId : undefined;
  const ownerEmailLen =
    typeof existingData.ownerEmail === 'string' ? existingData.ownerEmail.length : -1;
  const ownerEmailMatch =
    typeof existingData.ownerEmail === 'string' && Boolean(currentUserEmail)
      ? existingData.ownerEmail.trim().toLowerCase() === currentUserEmail!.trim().toLowerCase()
      : undefined;
  const allowedLen = Array.isArray(existingData.allowedEmails)
    ? existingData.allowedEmails.length
    : -1;
  const extraKeys = allowedKeys ? keys.filter((k) => !allowedKeys.includes(k)) : [];

  const parts = [
    'exists=true',
    `keys=${keys.join(',')}`,
    `hasCreatedAt=${hasCreatedAt}`,
    `createdAtIsTs=${createdAtIsTs}`,
    `uidMatch=${uidMatch}`,
    `ownerEmailLen=${ownerEmailLen}`,
    `allowedLen=${allowedLen}`,
  ];
  if (ownerEmailMatch !== undefined) {
    parts.push(`ownerEmailMatch=${ownerEmailMatch}`);
  }
  if (idMatch !== undefined) {
    parts.push(`idMatch=${idMatch}`);
  }
  if (extraKeys.length > 0) {
    parts.push(`extraKeys=${extraKeys.join(',')}`);
  }
  if (expectedId && incomingPayload) {
    const merged = { ...existingData, ...incomingPayload };
    const violations = findInstitutePayloadViolations(merged, expectedId);
    parts.push(`payloadViolations=${violations.length > 0 ? violations.join(',') : 'none'}`);
  }
  if (incomingPayload) {
    const diffKeys = Object.keys(incomingPayload)
      .filter((k) => {
        if (!(k in existingData)) return true;
        try {
          return JSON.stringify(existingData[k]) !== JSON.stringify(incomingPayload[k]);
        } catch {
          return true;
        }
      })
      .sort();
    parts.push(`diffKeys=${diffKeys.length > 0 ? diffKeys.join(',') : 'none'}`);
  }
  return `[diag ${parts.join(' ')}]`;
}

function buildFallbackFailureError(
  stage: 'update->create' | 'create->update',
  firstErr: unknown,
  secondErr: unknown
): Error {
  const firstCode = getErrorCode(firstErr) || 'unknown';
  const secondCode = getErrorCode(secondErr) || 'unknown';
  const baseMessage = getErrorMessage(firstErr) || getErrorMessage(secondErr);
  const annotated = new Error(
    `${baseMessage} [upsert:${stage} first=${firstCode} second=${secondCode}]`
  );
  (annotated as { code?: string }).code = getErrorCode(secondErr) || getErrorCode(firstErr);
  return annotated;
}

export async function executeUpsertWithFallback(
  handlers: UpsertHandlers,
  knownExists?: boolean
): Promise<void> {
  let exists = knownExists;

  if (exists === undefined) {
    try {
      exists = await handlers.getExists();
    } catch (getErr) {
      const code = getErrorCode(getErr);
      const msg = getErrorMessage(getErr);
      if (
        code === 'permission-denied' ||
        code === 'unavailable' ||
        msg.includes('client is offline')
      ) {
        // Proceed to create via setDoc; if document already exists, write fallback handles updateDoc
        exists = false;
      } else {
        throw getErr;
      }
    }
  }

  if (exists) {
    try {
      await handlers.updateDoc();
    } catch (updateErr) {
      const code = getErrorCode(updateErr);
      if (code === 'not-found' || code === 'permission-denied') {
        // In Firestore rules, updateDoc on a non-existent doc hits resource == null and throws permission-denied.
        try {
          await handlers.createDoc();
        } catch (createErr) {
          throw buildFallbackFailureError('update->create', updateErr, createErr);
        }
      } else {
        throw updateErr;
      }
    }
    return;
  }

  try {
    await handlers.createDoc();
  } catch (createErr) {
    const code = getErrorCode(createErr);
    if (code === 'already-exists' || code === 'permission-denied') {
      // If document already exists, setDoc with createdAt: serverTimestamp() fails immutable createdAt rule.
      try {
        await handlers.updateDoc();
      } catch (updateErr) {
        throw buildFallbackFailureError('create->update', createErr, updateErr);
      }
    } else {
      throw createErr;
    }
  }
}
