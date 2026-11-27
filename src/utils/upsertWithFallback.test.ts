import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExistingDocSetPayload,
  buildExistingDocUpdatePayload,
  executeUpsertWithFallback,
  findInstitutePayloadViolations,
  summarizeSchemaMismatch,
} from './upsertWithFallback';

function makeCodeError(code: string, message = code) {
  return Object.assign(new Error(message), { code });
}

test('executeUpsertWithFallback falls back from updateDoc permission-denied to createDoc when document is missing', async () => {
  const calls: string[] = [];
  await executeUpsertWithFallback(
    {
      getExists: async () => {
        calls.push('get');
        return true;
      },
      updateDoc: async () => {
        calls.push('update');
        throw makeCodeError('permission-denied', 'Missing or insufficient permissions.');
      },
      createDoc: async () => {
        calls.push('create');
      },
    },
    true
  );

  assert.deepEqual(calls, ['update', 'create']);
});

test('executeUpsertWithFallback falls back from createDoc permission-denied to updateDoc when document already exists', async () => {
  const calls: string[] = [];
  await executeUpsertWithFallback(
    {
      getExists: async () => {
        calls.push('get');
        return false;
      },
      createDoc: async () => {
        calls.push('create');
        throw makeCodeError('permission-denied', 'createdAt immutable');
      },
      updateDoc: async () => {
        calls.push('update');
      },
    },
    false
  );

  assert.deepEqual(calls, ['create', 'update']);
});

test('executeUpsertWithFallback handles offline getExists and falls back from createDoc to updateDoc if doc already exists', async () => {
  const calls: string[] = [];
  await executeUpsertWithFallback({
    getExists: async () => {
      calls.push('get');
      throw makeCodeError('unavailable', 'Failed to get document because the client is offline.');
    },
    createDoc: async () => {
      calls.push('create');
      throw makeCodeError('permission-denied', 'Already exists');
    },
    updateDoc: async () => {
      calls.push('update');
    },
  });

  assert.deepEqual(calls, ['get', 'create', 'update']);
});

test('executeUpsertWithFallback propagates genuine permission-denied with stage and code diagnostics when both create and update fail', async () => {
  await assert.rejects(
    () =>
      executeUpsertWithFallback(
        {
          getExists: async () => true,
          updateDoc: async () => {
            throw makeCodeError('permission-denied', 'Missing or insufficient permissions.');
          },
          createDoc: async () => {
            throw makeCodeError('permission-denied', 'Missing or insufficient permissions.');
          },
        },
        true
      ),
    /Missing or insufficient permissions\. \[upsert:update->create first=permission-denied second=permission-denied\]/
  );
});

test('buildExistingDocSetPayload preserves valid createdAt timestamp, ownerUid, and ownerEmail on existing legacy docs', () => {
  const existingTimestamp = { seconds: 1700000000, nanoseconds: 0, toDate: () => new Date(1700000000000) };
  const serverSentinel = { _methodName: 'serverTimestamp' };

  const payload = buildExistingDocSetPayload(
    {
      id: 'bbc-JReFPM5a',
      ownerUid: 'user-123',
      ownerEmail: 'editor@example.com',
      allowedEmails: ['editor@example.com'],
    },
    {
      createdAt: existingTimestamp,
      ownerUid: 'owner-orig',
      ownerEmail: 'Owner@Example.com',
      allowedEmails: ['owner@example.com', 'editor@example.com'],
      legacyExtra: true,
    },
    'user-123',
    serverSentinel
  );

  assert.equal(payload.createdAt, existingTimestamp);
  assert.equal(payload.updatedAt, serverSentinel);
  assert.equal(payload.ownerUid, 'owner-orig');
  assert.equal(payload.ownerEmail, 'Owner@Example.com');
  assert.deepEqual(payload.allowedEmails, ['owner@example.com', 'editor@example.com']);
});

test('buildExistingDocSetPayload uses serverTimestamp when existing doc lacks createdAt', () => {
  const serverSentinel = { _methodName: 'serverTimestamp' };
  const payload = buildExistingDocSetPayload(
    {
      id: 'bbc-JReFPM5a',
      ownerUid: 'user-123',
      ownerEmail: 'owner@example.com',
    },
    {
      ownerUid: 'user-123',
    },
    'user-123',
    serverSentinel
  );

  assert.equal(payload.createdAt, serverSentinel);
  assert.equal(payload.updatedAt, serverSentinel);
  assert.equal(payload.id, 'bbc-JReFPM5a');
  assert.equal(payload.ownerEmail, 'owner@example.com');
});

test('buildExistingDocUpdatePayload omits allowedEmails when collaborator updates non-owned doc', () => {
  const serverSentinel = { _methodName: 'serverTimestamp' };
  const update = buildExistingDocUpdatePayload(
    { allowedEmails: ['a@b.com'], currency: 'PKR' },
    { ownerUid: 'owner-1' },
    'collab-2',
    serverSentinel
  );

  assert.equal('allowedEmails' in update, false);
  assert.equal(update.currency, 'PKR');
  assert.equal(update.updatedAt, serverSentinel);
});

test('findInstitutePayloadViolations passes valid institute payloads and flags constraint mismatches', () => {
  const valid = {
    id: 'xyz-KSDdiLvK',
    ownerUid: 'KSDdiLvKv3fSpMo3REF8C6vW4312',
    ownerEmail: 'my842316@gmail.com',
    allowedEmails: ['my842316@gmail.com'],
    profile: {
      name: 'XYZ Academy',
      tagline: '',
      address: '',
      phone: '',
      email: '',
      principalName: 'Principal',
      logoDataUrl: '',
    },
    principal: {
      username: 'principal',
      password: 'secret',
      email: '',
      recoveryCode: 'RECOVER-2026',
    },
    classes: ['Class 1'],
    sections: ['A'],
    subjects: ['English'],
    terms: ['Mid Term'],
    defaultMonthlyFee: 5000,
    currency: 'PKR',
    instituteType: 'k10',
    sessions: [{ id: 's1', name: '2026', start: '', end: '', active: true }],
  };

  assert.deepEqual(findInstitutePayloadViolations(valid, 'xyz-KSDdiLvK'), []);

  const invalid = {
    ...valid,
    profile: { ...valid.profile, logoDataUrl: undefined, unexpectedKey: 'x' },
    defaultMonthlyFee: -5,
    extraField: true,
  };
  const violations = findInstitutePayloadViolations(invalid, 'xyz-KSDdiLvK');
  assert.equal(violations.includes('extra:extraField'), true);
  assert.equal(violations.includes('profile.extra:unexpectedKey'), true);
  assert.equal(violations.includes('profile.logoDataUrl'), true);
  assert.equal(violations.includes('defaultMonthlyFee'), true);
});

test('summarizeSchemaMismatch emits zero-PII diagnostic keys, payloadViolations, ownerEmailMatch, and diffKeys', () => {
  const validProfile = {
    name: 'BBC School',
    tagline: '',
    address: '',
    phone: '',
    email: '',
    principalName: 'Principal',
    logoDataUrl: '',
  };
  const validPrincipal = {
    username: 'principal',
    password: 'pw',
    email: '',
    recoveryCode: 'RC1',
  };
  const diag = summarizeSchemaMismatch(
    {
      ownerUid: 'uid-1',
      ownerEmail: 'Secret@Example.com',
      allowedEmails: ['secret@example.com'],
      legacyStudents: [],
    },
    'bbc-JReFPM5a',
    'uid-1',
    ['id', 'ownerUid', 'ownerEmail', 'allowedEmails', 'createdAt', 'updatedAt'],
    {
      id: 'bbc-JReFPM5a',
      ownerUid: 'uid-1',
      ownerEmail: 'Secret@Example.com',
      allowedEmails: ['secret@example.com'],
      profile: validProfile,
      principal: validPrincipal,
      classes: ['Class 1'],
      sections: ['A'],
      subjects: ['Math'],
      terms: ['Term 1'],
      defaultMonthlyFee: 3000,
      currency: 'PKR',
      instituteType: 'k10',
      sessions: [{ id: 's1', name: '2026', start: '', end: '', active: true }],
    },
    'secret@example.com'
  );

  assert.equal(diag.includes('Secret@Example.com'), false);
  assert.equal(diag.includes('secret@example.com'), false);
  assert.equal(diag.includes('uid-1'), false);
  assert.match(diag, /hasCreatedAt=false/);
  assert.match(diag, /idMatch=false/);
  assert.match(diag, /uidMatch=true/);
  assert.match(diag, /ownerEmailMatch=true/);
  assert.match(diag, /extraKeys=legacyStudents/);
  assert.match(diag, /payloadViolations=extra:legacyStudents/);
  assert.match(diag, /diffKeys=.*profile/);
});
