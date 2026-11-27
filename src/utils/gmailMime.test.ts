import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoSchool } from '../data/seedData';
import {
  buildFeeReceiptConfirmationDraft,
  buildRawMimeEmail,
  buildStaffAccessConfirmationDraft,
  buildStudentPortalConfirmationDraft,
  isValidEmailAddress,
  sanitizeHeaderValue,
} from './gmailMime';

function decodeBase64Url(b64u: string): string {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

test('isValidEmailAddress and sanitizeHeaderValue block malformed emails and CRLF injection', () => {
  assert.equal(isValidEmailAddress('teacher@gmail.com'), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress('bad\r\nBcc:evil@example.com'), false);
  assert.equal(sanitizeHeaderValue('Hello\r\nBcc: evil@example.com'), 'Hello Bcc: evil@example.com');
});

test('buildRawMimeEmail encodes UTF-8 headers and body into valid base64url MIME', () => {
  const raw = buildRawMimeEmail({
    contextLabel: 'Test',
    to: 'parent@gmail.com',
    replyTo: 'school@alnoorgrammar.edu.pk',
    subject: 'Al-Noor — Fee Receipt Confirmation',
    bodyText: 'Payment received.\nThank you!',
  });

  assert.equal(/[+/=]/.test(raw), false);
  const decoded = decodeBase64Url(raw);
  assert.match(decoded, /^To: parent@gmail\.com\r\n/);
  assert.match(decoded, /\r\nReply-To: school@alnoorgrammar\.edu\.pk\r\n/);
  assert.match(decoded, /\r\nSubject: =\?UTF-8\?B\?/);
  assert.match(decoded, /\r\n\r\nPayment received\.\r\nThank you!$/);

  assert.throws(
    () =>
      buildRawMimeEmail({
        contextLabel: 'Invalid',
        to: 'invalid-email',
        subject: 'Hi',
        bodyText: 'Body',
      }),
    /valid recipient email/i
  );
});

test('draft builders generate staff, student portal, and fee receipt confirmations cleanly', () => {
  const school = createDemoSchool();
  const staffDraft = buildStaffAccessConfirmationDraft(
    school,
    'staff@gmail.com',
    'https://ais-dev-demo-123.asia-east1.run.app'
  );
  assert.equal(staffDraft.to, 'staff@gmail.com');
  assert.match(staffDraft.bodyText, /https:\/\/ais-pre-demo-123\.asia-east1\.run\.app/);

  const student = school.students[0];
  const stuDraft = buildStudentPortalConfirmationDraft(
    school,
    { ...student, portalEmail: 'student@gmail.com' },
    'https://ais-pre-demo-123.asia-east1.run.app'
  );
  assert.equal(stuDraft.to, 'student@gmail.com');
  assert.match(stuDraft.bodyText, new RegExp(student.roll));

  const fee = school.fees[0];
  const feeDraft = buildFeeReceiptConfirmationDraft(school, fee, student);
  assert.match(feeDraft.subject, new RegExp(fee.receiptNo));
  assert.match(feeDraft.bodyText, new RegExp(fee.month));
});
