import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyCloudError } from './cloudError';

test('classifyCloudError identifies FirestoreErrorInfo JSON permission-denied and formats security rules guidance', () => {
  const err = new Error(
    JSON.stringify({
      error:
        'Missing or insufficient permissions. [upsert:update->create first=permission-denied second=permission-denied] [diag exists=true]',
      operationType: 'write',
      path: 'institutes/xyz-123',
      authInfo: {
        userId: 'uid-1',
        email: 'owner@example.com',
        emailVerified: true,
      },
    })
  );

  const classified = classifyCloudError(err);
  assert.equal(classified.category, 'permission-denied');
  assert.equal(classified.title, 'Cloud Permission Rejected (Security Rules)');
  assert.match(classified.message, /security rules blocked permission to save institute cloud data/i);
  assert.equal(classified.operationType, 'write');
  assert.equal(classified.path, 'institutes/xyz-123');
  assert.ok(classified.instructions.length >= 3);
  // Ensure PII never leaks into user-facing text
  assert.equal(classified.message.includes('owner@example.com'), false);
  assert.equal(classified.instructions.join(' ').includes('owner@example.com'), false);
});

test('classifyCloudError includes email verification step when authInfo.emailVerified is false', () => {
  const err = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'list',
      path: 'studentPortals',
      authInfo: {
        emailVerified: false,
      },
    })
  );

  const classified = classifyCloudError(err);
  assert.equal(classified.category, 'permission-denied');
  assert.match(classified.message, /read student portal cloud records/i);
  assert.match(classified.instructions[0], /email is not verified/i);
});

test('classifyCloudError identifies Firebase error code permission-denied directly', () => {
  const err = Object.assign(new Error('PERMISSION_DENIED'), {
    code: 'permission-denied',
  });

  const classified = classifyCloudError(err);
  assert.equal(classified.category, 'permission-denied');
  assert.match(classified.title, /Permission Rejected/i);
});

test('classifyCloudError distinguishes offline and network failures from permission errors', () => {
  const offlineErr = new Error(
    JSON.stringify({
      error: 'Failed to get document because the client is offline.',
      operationType: 'write',
      path: 'institutes/abc',
    })
  );

  const classifiedOffline = classifyCloudError(offlineErr);
  assert.equal(classifiedOffline.category, 'network');
  assert.equal(classifiedOffline.title, 'Cloud Connection Unavailable');

  const netErr = Object.assign(new Error('Network error'), {
    code: 'auth/network-request-failed',
  });
  const classifiedNet = classifyCloudError(netErr);
  assert.equal(classifiedNet.category, 'network');
});

test('classifyCloudError identifies quota errors and auth popup errors', () => {
  const quotaErr = Object.assign(new Error('Quota exceeded for free tier'), {
    code: 'resource-exhausted',
  });
  assert.equal(classifyCloudError(quotaErr).category, 'quota');

  const popupErr = Object.assign(new Error('Firebase: Error (auth/popup-closed-by-user).'), {
    code: 'auth/popup-closed-by-user',
  });
  const classifiedAuth = classifyCloudError(popupErr);
  assert.equal(classifiedAuth.category, 'auth');
  assert.match(classifiedAuth.message, /closed before signing in/i);
});

test('classifyCloudError strips internal upsert/diag markers for unknown API errors', () => {
  const unknownErr = new Error(
    JSON.stringify({
      error: 'Unexpected payload mismatch [upsert:create->update first=aborted second=internal] [diag exists=true]',
      operationType: 'write',
      path: 'institutes/abc/students/stu_1',
    })
  );

  const classified = classifyCloudError(unknownErr, 'Fallback context');
  assert.equal(classified.category, 'unknown');
  assert.equal(classified.message, 'Unexpected payload mismatch');
  assert.equal(classified.message.includes('[diag'), false);
});
