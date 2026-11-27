import type { FeeRecord, SchoolData, Student } from '../types/erp';
import { formatMoney, getShareablePortalUrl } from './erpLogic';

export interface GmailDraft {
  contextLabel: string;
  to: string;
  subject: string;
  bodyText: string;
  replyTo?: string;
}

const SIMPLE_EMAIL_RE = /^[^\s@<>()[\]\\,;:\"]+@[^\s@<>()[\]\\,;:\"]+\.[^\s@<>()[\]\\,;:\"]{2,}$/;

export function isValidEmailAddress(email: string): boolean {
  const clean = email.trim();
  return clean.length >= 5 && clean.length <= 160 && SIMPLE_EMAIL_RE.test(clean);
}

export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function encodeBase64Url(utf8Text: string): string {
  const bytes = new TextEncoder().encode(utf8Text);
  let base64: string;
  if (typeof Buffer !== 'undefined') {
    base64 = Buffer.from(bytes).toString('base64');
  } else {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    base64 = btoa(binary);
  }
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeSubjectHeader(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  const bytes = new TextEncoder().encode(clean);
  const b64 =
    typeof Buffer !== 'undefined'
      ? Buffer.from(bytes).toString('base64')
      : (() => {
          let binary = '';
          for (let i = 0; i < bytes.length; i += 1) {
            binary += String.fromCharCode(bytes[i]);
          }
          return btoa(binary);
        })();
  return `=?UTF-8?B?${b64}?=`;
}

export function buildRawMimeEmail(draft: GmailDraft): string {
  const to = sanitizeHeaderValue(draft.to);
  if (!isValidEmailAddress(to)) {
    throw new Error('Please enter a valid recipient email address.');
  }
  const subject = sanitizeHeaderValue(draft.subject);
  if (!subject) {
    throw new Error('Email subject cannot be empty.');
  }
  const body = draft.bodyText.replace(/\r\n/g, '\n').trim();
  if (!body) {
    throw new Error('Email message body cannot be empty.');
  }

  const headers: string[] = [
    `To: ${to}`,
    `Subject: ${encodeSubjectHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];

  const replyTo = draft.replyTo ? sanitizeHeaderValue(draft.replyTo) : '';
  if (replyTo && isValidEmailAddress(replyTo)) {
    headers.splice(1, 0, `Reply-To: ${replyTo}`);
  }

  const mimeMessage = `${headers.join('\r\n')}\r\n\r\n${body.replace(/\n/g, '\r\n')}`;
  return encodeBase64Url(mimeMessage);
}

export function buildStaffAccessConfirmationDraft(
  school: SchoolData,
  recipientEmail: string,
  origin: string
): GmailDraft {
  const portalUrl = getShareablePortalUrl(origin, school.id);
  const schoolName = school.profile.name || 'Registered Institute';
  const principalName = school.profile.principalName || 'Principal';

  return {
    contextLabel: 'Staff Cloud Access Confirmation',
    to: recipientEmail.trim(),
    replyTo: school.profile.email || school.ownerEmail || undefined,
    subject: `${schoolName} — Cloud ERP Access Confirmed`,
    bodyText: [
      'Assalamu Alaikum / Hello,',
      '',
      `Your Google account (${recipientEmail.trim()}) has been authorized to access ${schoolName} on TaleemCore School ERP.`,
      '',
      'How to sign in on your device:',
      `1. Open the institute portal link: ${portalUrl}`,
      `2. Click "Sign in with Google" using ${recipientEmail.trim()}.`,
      '3. Your institute records will sync automatically across devices.',
      '',
      'Regards,',
      principalName,
      schoolName,
      school.profile.phone ? `Contact: ${school.profile.phone}` : '',
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n')
      .trim(),
  };
}

export function buildStudentPortalConfirmationDraft(
  school: SchoolData,
  student: Student,
  origin: string
): GmailDraft {
  const portalUrl = getShareablePortalUrl(origin, school.id);
  const schoolName = school.profile.name || 'Registered Institute';
  const recipient = (student.portalEmail || '').trim();

  return {
    contextLabel: `Student Portal Confirmation · ${student.name}`,
    to: recipient,
    replyTo: school.profile.email || school.ownerEmail || undefined,
    subject: `${schoolName} — Student Portal Confirmation (${student.name})`,
    bodyText: [
      `Dear Parent / ${student.name},`,
      '',
      `Your Student Portal cloud access for ${schoolName} is confirmed.`,
      '',
      'Student Details:',
      `- Name: ${student.name}`,
      `- Roll Number: ${student.roll}`,
      `- Class: ${student.className}${student.section ? ` (${student.section})` : ''}`,
      '',
      'How to view attendance, exam marks, fee receipts, and certificates:',
      `1. Open the portal link: ${portalUrl}`,
      recipient
        ? `2. Sign in with Google using ${recipient} and click "Open Student Portal".`
        : '2. Sign in with your registered Roll Number and Portal Password.',
      '',
      'Regards,',
      school.profile.principalName || 'Principal',
      schoolName,
    ].join('\n'),
  };
}

export function buildFeeReceiptConfirmationDraft(
  school: SchoolData,
  fee: FeeRecord,
  student: Student | undefined
): GmailDraft {
  const schoolName = school.profile.name || 'Registered Institute';
  const studentName = student ? student.name : `Roll ${fee.roll}`;
  const formattedAmount = formatMoney(fee.amount, school.currency);

  return {
    contextLabel: `Fee Receipt Confirmation · ${fee.receiptNo}`,
    to: (student?.portalEmail || '').trim(),
    replyTo: school.profile.email || school.ownerEmail || undefined,
    subject: `${schoolName} — Fee Payment Confirmation (${fee.receiptNo})`,
    bodyText: [
      `Dear Parent / Guardian of ${studentName},`,
      '',
      `This confirms receipt of tuition fee payment at ${schoolName}.`,
      '',
      'Receipt Summary:',
      `- Receipt No: ${fee.receiptNo}`,
      `- Student: ${studentName} (Roll ${fee.roll}${student ? `, ${student.className}` : ''})`,
      `- Billing Month: ${fee.month}`,
      `- Amount Paid: ${formattedAmount}`,
      `- Status: ${fee.status}`,
      `- Payment Date: ${fee.date}`,
      fee.remarks ? `- Remarks: ${fee.remarks}` : '',
      '',
      'Thank you,',
      school.profile.principalName || 'Accounts Office',
      schoolName,
    ]
      .filter(Boolean)
      .join('\n'),
  };
}
