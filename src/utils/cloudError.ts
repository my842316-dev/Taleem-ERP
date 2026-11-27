export type CloudErrorCategory =
  | 'permission-denied'
  | 'network'
  | 'auth'
  | 'quota'
  | 'unknown';

export interface ClassifiedCloudError {
  category: CloudErrorCategory;
  title: string;
  message: string;
  instructions: string[];
  operationType?: string;
  path?: string;
}

interface ParsedFirestoreErrorInfo {
  error?: unknown;
  operationType?: unknown;
  path?: unknown;
  authInfo?: {
    emailVerified?: unknown;
  };
}

function getErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code.trim() : '';
}

function getRawErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string') return msg;
  }
  return String(error ?? '');
}

function tryParseFirestoreErrorJson(rawMessage: string): ParsedFirestoreErrorInfo | null {
  const trimmed = rawMessage.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  try {
    const parsed = JSON.parse(trimmed) as ParsedFirestoreErrorInfo;
    if (parsed && typeof parsed === 'object' && 'error' in parsed) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function stripDiagnosticSuffix(message: string): string {
  return message
    .replace(/\s*\[upsert:[^\]]*\]/g, '')
    .replace(/\s*\[diag [^\]]*\]/g, '')
    .trim();
}

function describeOperationVerb(operationType?: string): string {
  switch (operationType) {
    case 'get':
    case 'list':
      return 'read';
    case 'create':
      return 'create';
    case 'update':
      return 'update';
    case 'delete':
      return 'delete';
    case 'write':
      return 'save';
    default:
      return 'sync';
  }
}

function describeTargetResource(path?: string): string {
  if (!path) return 'cloud records';
  if (path.startsWith('studentPortals')) return 'student portal cloud records';
  if (path.includes('/students/')) return 'student records';
  if (path.includes('/teachers/')) return 'faculty records';
  if (path.includes('/fees/')) return 'fee ledger records';
  if (path.includes('/salaries/')) return 'payroll records';
  if (path.includes('/results/')) return 'exam result records';
  if (path.includes('/periodicMarks/')) return 'periodic marks';
  if (path.includes('/studentAttendance/') || path.includes('/teacherAttendance/')) {
    return 'attendance records';
  }
  if (path.includes('/certificates/')) return 'certificate records';
  if (path.startsWith('institutes')) return 'institute cloud data';
  return 'cloud records';
}

export function classifyCloudError(
  error: unknown,
  fallbackContext?: string
): ClassifiedCloudError {
  const rawMessage = getRawErrorMessage(error);
  const code = getErrorCode(error);
  const parsed = tryParseFirestoreErrorJson(rawMessage);

  const innerMessage =
    parsed && typeof parsed.error === 'string' ? parsed.error : rawMessage;
  const operationType =
    parsed && typeof parsed.operationType === 'string'
      ? parsed.operationType
      : undefined;
  const path =
    parsed && typeof parsed.path === 'string' ? parsed.path : undefined;
  const emailVerified = parsed?.authInfo?.emailVerified;

  const combined = `${code} ${innerMessage} ${rawMessage}`;

  // 1. Firestore Security Rules / Permission Denied
  if (
    code === 'permission-denied' ||
    /permission-denied|Missing or insufficient permissions|insufficient permissions/i.test(
      combined
    )
  ) {
    const verb = describeOperationVerb(operationType);
    const target = describeTargetResource(path);
    const instructions: string[] = [];

    if (emailVerified === false) {
      instructions.push(
        'Your Google account email is not verified. Verify your email in your Google Account settings, then sign out and sign in again.'
      );
    }

    instructions.push(
      'Confirm you are signed in with the Google account that owns this institute or is listed in Authorized Google Accounts.'
    );
    instructions.push(
      'If ownership or authorized emails were recently updated, disconnect Google in Sessions & Settings and sign back in to refresh your session.'
    );
    instructions.push(
      'Check that institute data stays within cloud limits (up to 30 authorized emails, image uploads under 340 KB).'
    );

    return {
      category: 'permission-denied',
      title: 'Cloud Permission Rejected (Security Rules)',
      message: `Firestore security rules blocked permission to ${verb} ${target}. Your changes remain saved locally on this device.`,
      instructions,
      operationType,
      path,
    };
  }

  // 2. Firestore Quota Exhausted
  if (
    code === 'resource-exhausted' ||
    /resource-exhausted|Quota exceeded/i.test(combined)
  ) {
    return {
      category: 'quota',
      title: 'Cloud Daily Quota Reached',
      message:
        'Your Firebase Firestore daily read/write quota has been reached. Local changes remain saved on this device.',
      instructions: [
        'Free-tier Firestore quota resets automatically the next day.',
        'You can inspect or upgrade database limits in the Firebase Console.',
      ],
      operationType,
      path,
    };
  }

  // 3. Network / Offline / Connectivity / Timeout
  if (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'auth/network-request-failed' ||
    /client is offline|network-request-failed|unavailable|deadline-exceeded|timed out|offline|failed to fetch/i.test(
      combined
    )
  ) {
    return {
      category: 'network',
      title: 'Cloud Connection Unavailable',
      message:
        'Could not reach Firebase Cloud due to a network or offline connection issue. Your data is safely saved locally.',
      instructions: [
        'Check your internet connection and retry the action.',
        'If behind a firewall, VPN, or content blocker, allow connections to Firebase and Google APIs.',
      ],
      operationType,
      path,
    };
  }

  // 4. Firebase Auth & Verification Errors
  if (
    code.startsWith('auth/') ||
    /auth\/|popup-closed-by-user|popup-blocked|cancelled-popup-request|email must be verified/i.test(
      combined
    )
  ) {
    let message = stripDiagnosticSuffix(innerMessage) || 'Google authentication failed.';
    const instructions: string[] = [];

    if (/popup-closed-by-user|cancelled-popup-request/i.test(combined)) {
      message = 'The Google sign-in window was closed before signing in.';
      instructions.push('Click Sign in with Google again and complete the account selection.');
    } else if (/popup-blocked/i.test(combined)) {
      message = 'Your browser blocked the Google sign-in popup window.';
      instructions.push('Allow popups for this site in your browser settings and try again.');
    } else if (/email must be verified|emailVerified/i.test(combined)) {
      message = 'Your Google account email must be verified before using cloud sync.';
      instructions.push('Verify your email with Google, then sign out and sign back in.');
    } else {
      instructions.push('Retry signing in with Google or try another verified Google account.');
    }

    return {
      category: 'auth',
      title: 'Google Authentication Error',
      message,
      instructions,
      operationType,
      path,
    };
  }

  // 5. Other API / Runtime Errors
  const cleaned = stripDiagnosticSuffix(innerMessage);
  const message =
    cleaned && !cleaned.startsWith('{')
      ? cleaned
      : fallbackContext || 'An unexpected cloud API error occurred. Local changes remain saved.';

  return {
    category: 'unknown',
    title: 'Cloud Sync Error',
    message,
    instructions: [
      'Your updates remain saved locally on this device.',
      'Retry the operation or reconnect your Google account in Sessions & Settings.',
    ],
    operationType,
    path,
  };
}
