import { createSeedDatabase, DEMO_SCHOOL_ID } from '../data/seedData';
import type { AuthSession, ErpDatabase, InstituteType, SchoolData } from '../types/erp';
import {
  DEFAULT_CLASSES,
  DEFAULT_MONTHLY_FEE,
  DEFAULT_SECTIONS,
  DEFAULT_SUBJECTS,
  DEFAULT_TERMS,
  ensureDefaultSessions,
  getSchoolCurrency,
  INSTITUTE_PRESETS,
  normalizeEmail,
  safeParseStorageKey,
  sanitizeMediaUrl,
} from './erpLogic';

const DB_STORAGE_KEY = 'taleemcore_erp_db_v1';
const AUTH_STORAGE_KEY = 'taleemcore_erp_auth_v1';
const CURRENT_SCHOOL_KEY = 'taleemcore_current_school_v1';

export function normalizeSchoolData(raw: Partial<SchoolData>, fallbackId: string): SchoolData {
  const id = raw.id || fallbackId;
  const rawType = raw.instituteType;
  const instituteType: InstituteType | undefined =
    typeof rawType === 'string' && rawType in INSTITUTE_PRESETS
      ? (rawType as InstituteType)
      : undefined;

  return {
    id,
    ownerUid: typeof raw.ownerUid === 'string' ? raw.ownerUid : undefined,
    ownerEmail: typeof raw.ownerEmail === 'string' ? raw.ownerEmail : undefined,
    allowedEmails: Array.isArray(raw.allowedEmails)
      ? raw.allowedEmails.filter((e): e is string => typeof e === 'string' && e.trim() !== '')
      : undefined,
    instituteType,
    currency: getSchoolCurrency(raw.currency),
    profile: {
      name: raw.profile?.name || 'Registered Institute',
      tagline: raw.profile?.tagline || 'Academic Management System',
      address: raw.profile?.address || '',
      phone: raw.profile?.phone || '',
      email: raw.profile?.email || '',
      principalName: raw.profile?.principalName || 'Principal',
      logoDataUrl: sanitizeMediaUrl(raw.profile?.logoDataUrl) ?? undefined,
    },
    principal: {
      username: raw.principal?.username || 'principal',
      password: raw.principal?.password ?? 'admin123',
      email: raw.principal?.email || raw.profile?.email || 'principal@school.edu',
      recoveryCode: raw.principal?.recoveryCode || 'RECOVER-2026',
    },
    classes: raw.classes && raw.classes.length > 0 ? raw.classes : [...DEFAULT_CLASSES],
    sections:
      raw.sections && raw.sections.length > 0 ? raw.sections : [...DEFAULT_SECTIONS],
    subjects:
      raw.subjects && raw.subjects.length > 0 ? raw.subjects : [...DEFAULT_SUBJECTS],
    terms: raw.terms && raw.terms.length > 0 ? raw.terms : [...DEFAULT_TERMS],
    defaultMonthlyFee:
      typeof raw.defaultMonthlyFee === 'number' &&
      Number.isFinite(raw.defaultMonthlyFee) &&
      raw.defaultMonthlyFee >= 0
        ? raw.defaultMonthlyFee
        : DEFAULT_MONTHLY_FEE,
    sessions: ensureDefaultSessions(raw.sessions),
    students: Array.isArray(raw.students)
      ? raw.students.map((s) => {
          const email = normalizeEmail(s.portalEmail);
          return {
            ...s,
            portalEmail: email && email.includes('@') ? email : undefined,
          };
        })
      : [],
    teachers: Array.isArray(raw.teachers) ? raw.teachers : [],
    studentAttendance: Array.isArray(raw.studentAttendance) ? raw.studentAttendance : [],
    teacherAttendance: Array.isArray(raw.teacherAttendance) ? raw.teacherAttendance : [],
    periodicMarks: Array.isArray(raw.periodicMarks) ? raw.periodicMarks : [],
    results: Array.isArray(raw.results)
      ? raw.results.map((r, idx) => ({
          ...r,
          id: r.id || `res-legacy-${idx}-${r.roll}`,
        }))
      : [],
    fees: Array.isArray(raw.fees) ? raw.fees : [],
    salaries: Array.isArray(raw.salaries) ? raw.salaries : [],
    certificates: Array.isArray(raw.certificates) ? raw.certificates : [],
  };
}

export function loadDatabase(): ErpDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<ErpDatabase>;
    if (!parsed || typeof parsed !== 'object' || !parsed.schools || Object.keys(parsed.schools).length === 0) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const normalizedSchools: Record<string, SchoolData> = {};
    for (const [key, val] of Object.entries(parsed.schools)) {
      normalizedSchools[key] = normalizeSchoolData(val, key);
    }
    return { schools: normalizedSchools };
  } catch {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

export function saveDatabase(db: ErpDatabase): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadAuthSession(db: ErpDatabase): AuthSession | null {
  try {
    const rawAuth = localStorage.getItem(AUTH_STORAGE_KEY);
    const savedSchoolId = safeParseStorageKey(localStorage.getItem(CURRENT_SCHOOL_KEY));
    if (!rawAuth) return null;
    const parsed = JSON.parse(rawAuth) as AuthSession;
    const schoolId = parsed.schoolId || savedSchoolId || DEMO_SCHOOL_ID;
    if (parsed.role === 'student' && parsed.isCloudStudent && parsed.studentRoll) {
      return { ...parsed, schoolId };
    }
    const school = db.schools[schoolId];
    if (!school) return null;
    if (
      parsed.role === 'teacher' &&
      (!parsed.teacherId || !school.teachers.some((t) => t.id === parsed.teacherId))
    ) {
      return null;
    }
    if (
      parsed.role === 'student' &&
      (!parsed.studentRoll ||
        !school.students.some(
          (s) => s.roll.trim().toUpperCase() === parsed.studentRoll!.trim().toUpperCase()
        ))
    ) {
      return null;
    }
    return { ...parsed, schoolId };
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return;
    }
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    localStorage.setItem(CURRENT_SCHOOL_KEY, session.schoolId);
  } catch {
    // Ignore storage errors
  }
}

export function loadLastSchoolId(db: ErpDatabase): string {
  const saved = safeParseStorageKey(localStorage.getItem(CURRENT_SCHOOL_KEY));
  if (saved && db.schools[saved]) return saved;
  const keys = Object.keys(db.schools);
  return keys[0] || DEMO_SCHOOL_ID;
}

export function importBackupPayload(
  jsonText: string,
  currentDb: ErpDatabase
): { db: ErpDatabase; importedCount: number; activeSchoolId: string } {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON backup structure.');
  }

  // Multi-school database format
  if (parsed.schools && typeof parsed.schools === 'object') {
    const merged: Record<string, SchoolData> = { ...currentDb.schools };
    let count = 0;
    let lastId = '';
    for (const [k, v] of Object.entries(parsed.schools)) {
      if (v && typeof v === 'object') {
        merged[k] = normalizeSchoolData(v as Partial<SchoolData>, k);
        lastId = k;
        count++;
      }
    }
    if (count === 0) {
      throw new Error('No schools found inside backup file.');
    }
    return {
      db: { schools: merged },
      importedCount: count,
      activeSchoolId: lastId,
    };
  }

  // Single-school export format (ensures principal account and sessions exist)
  const single = parsed as Partial<SchoolData>;
  const inferredId =
    single.id ||
    (single.profile?.name
      ? single.profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      : `school-${Date.now()}`);
  const normalized = normalizeSchoolData(single, inferredId);
  return {
    db: {
      schools: {
        ...currentDb.schools,
        [normalized.id]: normalized,
      },
    },
    importedCount: 1,
    activeSchoolId: normalized.id,
  };
}
