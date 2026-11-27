import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { firebaseAuth, firestoreDb, handleFirestoreError, OperationType } from '../firebase';
import type {
  CertificateRecord,
  FeeRecord,
  PeriodicMarkRecord,
  ResultRecord,
  SalaryRecord,
  SchoolData,
  Student,
  StudentAttendanceRecord,
  StudentPortalSyncRecord,
  Teacher,
  TeacherAttendanceRecord,
} from '../types/erp';
import {
  buildStudentPortalRecord,
  DEFAULT_CLASSES,
  DEFAULT_MONTHLY_FEE,
  DEFAULT_SECTIONS,
  DEFAULT_SUBJECTS,
  DEFAULT_TERMS,
  ensureDefaultSessions,
  getSchoolCurrency,
  normalizeEmail,
  normRoll,
  prepareSchoolForCloudUpload,
  toFirestoreDocId,
} from '../utils/erpLogic';
import { normalizeSchoolData } from '../utils/storage';
import {
  buildExistingDocSetPayload,
  buildExistingDocUpdatePayload,
  executeUpsertWithFallback,
  summarizeSchemaMismatch,
} from '../utils/upsertWithFallback';

export { toFirestoreDocId };

const schoolWriteQueues = new Map<string, Promise<unknown>>();
const confirmedCloudInstitutes = new Set<string>();

function enqueueSchoolSync<T>(schoolId: string, task: () => Promise<T>): Promise<T> {
  const previous = schoolWriteQueues.get(schoolId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  schoolWriteQueues.set(schoolId, next);
  return next.finally(() => {
    if (schoolWriteQueues.get(schoolId) === next) {
      schoolWriteQueues.delete(schoolId);
    }
  });
}

const MAX_INLINE_MEDIA_LEN = 340000;

function clampStr(val: string | undefined | null, maxLen: number): string {
  const s = String(val ?? '');
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampMediaUrl(val: string | undefined | null): string {
  const s = String(val ?? '').trim();
  if (!s || s.length > MAX_INLINE_MEDIA_LEN) return '';
  return s;
}

export function studentToDocId(roll: string): string {
  return `stu_${toFirestoreDocId(normRoll(roll))}`.slice(0, 128);
}

export function studentPortalDocId(schoolId: string, roll: string): string {
  const cleanSchool = toFirestoreDocId(schoolId).slice(0, 60);
  const cleanStudent = studentToDocId(roll).slice(0, 64);
  return `${cleanSchool}__${cleanStudent}`.slice(0, 128);
}

function normalizeAllowedEmails(
  emails: string[] | undefined,
  ownerEmail: string
): string[] {
  const ownerLower = ownerEmail.trim().toLowerCase();
  const seen = new Set<string>();
  const result: string[] = [];
  if (ownerLower) {
    seen.add(ownerLower);
    result.push(ownerLower);
  }
  for (const raw of emails || []) {
    const clean = raw.trim().toLowerCase();
    if (clean && clean.length >= 3 && clean.length <= 160 && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
      if (result.length >= 30) break;
    }
  }
  return result;
}

function resolveOwnership(school: SchoolData, user: User) {
  const ownerUid = school.ownerUid || user.uid;
  const ownerEmail = (school.ownerEmail || user.email || '').trim().toLowerCase();
  const allowedEmails = normalizeAllowedEmails(school.allowedEmails, ownerEmail);
  return { ownerUid, ownerEmail, allowedEmails };
}

function nonEmptyClampedList(
  items: string[] | undefined,
  fallback: string[],
  maxLen: number,
  maxItems: number
): string[] {
  const cleaned = (items || [])
    .map((v) => clampStr(v.trim(), maxLen))
    .filter(Boolean);
  const source = cleaned.length > 0 ? cleaned : fallback;
  return source.map((v) => clampStr(v.trim(), maxLen)).filter(Boolean).slice(0, maxItems);
}

function buildInstituteFields(school: SchoolData, allowedEmails: string[]) {
  const classes = nonEmptyClampedList(school.classes, DEFAULT_CLASSES, 60, 50);
  const sections = nonEmptyClampedList(school.sections, DEFAULT_SECTIONS, 40, 30);
  const subjects = nonEmptyClampedList(school.subjects, DEFAULT_SUBJECTS, 120, 50);
  const terms = nonEmptyClampedList(school.terms, DEFAULT_TERMS, 80, 30);

  return {
    allowedEmails,
    profile: {
      name: clampStr(school.profile.name.trim() || 'Registered Institute', 120),
      tagline: clampStr(school.profile.tagline, 200),
      address: clampStr(school.profile.address, 300),
      phone: clampStr(school.profile.phone, 40),
      email: clampStr(school.profile.email, 160),
      principalName: clampStr(school.profile.principalName.trim() || 'Principal', 120),
      logoDataUrl: clampMediaUrl(school.profile.logoDataUrl),
    },
    principal: {
      username: clampStr(school.principal.username.trim() || 'principal', 80),
      password: clampStr(school.principal.password || 'admin123', 120),
      email: clampStr(school.principal.email, 160),
      recoveryCode: clampStr(school.principal.recoveryCode.trim() || 'RECOVER-2026', 60),
    },
    classes,
    sections,
    subjects,
    terms,
    defaultMonthlyFee: Math.min(
      10000000,
      Math.max(0, Number(school.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE) || 0)
    ),
    currency: getSchoolCurrency(school.currency),
    instituteType: clampStr(school.instituteType || 'k10', 40),
    sessions: ensureDefaultSessions(school.sessions).slice(0, 20),
  };
}

function buildStudentFields(s: Student, allowedEmails: string[]) {
  return {
    roll: clampStr(s.roll.trim(), 40),
    name: clampStr(s.name.trim() || 'Student', 120),
    fatherName: clampStr(s.fatherName, 120),
    className: clampStr(s.className.trim() || 'Class 1', 60),
    section: clampStr(s.section, 40),
    gender: (['Male', 'Female', 'Other'].includes(s.gender) ? s.gender : 'Male') as Student['gender'],
    dob: clampStr(s.dob, 20),
    phone: clampStr(s.phone, 40),
    address: clampStr(s.address, 300),
    cnic: clampStr(s.cnic, 30),
    monthlyFee: Math.min(10000000, Math.max(0, Number(s.monthlyFee) || 0)),
    admissionDate: clampStr(s.admissionDate, 20),
    status: (s.status === 'Graduated' ? 'Graduated' : 'Active') as Student['status'],
    portalPassword: clampStr(s.portalPassword, 120),
    portalEmail: clampStr(normalizeEmail(s.portalEmail), 160),
    bFormDataUrl: clampMediaUrl(s.bFormDataUrl),
    bFormFileName: clampStr(s.bFormFileName, 160),
    allowedEmails,
  };
}

function buildStudentPortalFields(
  school: SchoolData,
  student: Student,
  schoolId: string,
  allowedEmails: string[]
) {
  const record = buildStudentPortalRecord({ ...school, id: schoolId }, student);
  if (!record) return null;
  const portalId = studentPortalDocId(schoolId, student.roll);
  const cleanEmail = clampStr(record.portalEmail, 160);
  return {
    id: portalId,
    schoolId,
    allowedEmails,
    portalEmail: cleanEmail,
    instituteProfile: {
      name: clampStr(record.instituteProfile.name.trim() || 'Registered Institute', 120),
      tagline: clampStr(record.instituteProfile.tagline, 200),
      address: clampStr(record.instituteProfile.address, 300),
      phone: clampStr(record.instituteProfile.phone, 40),
      email: clampStr(record.instituteProfile.email, 160),
      principalName: clampStr(record.instituteProfile.principalName.trim() || 'Principal', 120),
      logoDataUrl: clampMediaUrl(record.instituteProfile.logoDataUrl),
    },
    currency: getSchoolCurrency(record.currency),
    sessions: ensureDefaultSessions(record.sessions).slice(0, 20),
    student: {
      roll: clampStr(record.student.roll.trim(), 40),
      name: clampStr(record.student.name.trim() || 'Student', 120),
      fatherName: clampStr(record.student.fatherName, 120),
      className: clampStr(record.student.className.trim() || 'Class 1', 60),
      section: clampStr(record.student.section, 40),
      gender: (['Male', 'Female', 'Other'].includes(record.student.gender)
        ? record.student.gender
        : 'Male') as Student['gender'],
      dob: clampStr(record.student.dob, 20),
      phone: clampStr(record.student.phone, 40),
      address: clampStr(record.student.address, 300),
      cnic: clampStr(record.student.cnic, 30),
      monthlyFee: Math.min(10000000, Math.max(0, Number(record.student.monthlyFee) || 0)),
      admissionDate: clampStr(record.student.admissionDate, 20),
      status: (record.student.status === 'Graduated' ? 'Graduated' : 'Active') as Student['status'],
      portalEmail: cleanEmail,
      bFormDataUrl: clampMediaUrl(record.student.bFormDataUrl),
      bFormFileName: clampStr(record.student.bFormFileName, 160),
    },
    studentAttendance: record.studentAttendance.slice(-500).map((a) => ({
      id: clampStr(a.id, 128),
      date: clampStr(a.date, 20),
      className: clampStr(a.className, 60),
      roll: clampStr(a.roll, 40),
      status: a.status,
    })),
    periodicMarks: record.periodicMarks.slice(-200).map((pm) => ({
      id: clampStr(pm.id, 128),
      date: clampStr(pm.date, 20),
      type: pm.type,
      className: clampStr(pm.className, 60),
      subject: clampStr(pm.subject, 120),
      totalMarks: Math.min(10000, Math.max(1, Number(pm.totalMarks) || 1)),
      entries: pm.entries.slice(0, 10).map((e) => ({
        roll: clampStr(e.roll, 40),
        marks: Math.max(0, Number(e.marks) || 0),
      })),
    })),
    results: record.results.slice(-200).map((r) => ({
      id: clampStr(r.id, 128),
      roll: clampStr(r.roll, 40),
      term: clampStr(r.term, 80),
      subject: clampStr(r.subject, 120),
      obtained: Math.max(0, Number(r.obtained) || 0),
      total: Math.max(1, Number(r.total) || 100),
      date: clampStr(r.date, 20),
    })),
    fees: record.fees.slice(-200).map((f) => ({
      id: clampStr(f.id, 128),
      receiptNo: clampStr(f.receiptNo, 60),
      roll: clampStr(f.roll, 40),
      month: clampStr(f.month, 20),
      amount: Math.min(10000000, Math.max(1, Number(f.amount) || 1)),
      status: f.status,
      date: clampStr(f.date, 20),
      remarks: clampStr(f.remarks, 240),
    })),
    certificates: record.certificates.slice(-50).map((c) => ({
      id: clampStr(c.id, 128),
      certNo: clampStr(c.certNo, 60),
      roll: clampStr(c.roll, 40),
      studentName: clampStr(c.studentName, 120),
      fatherName: clampStr(c.fatherName, 120),
      className: clampStr(c.className, 60),
      type: c.type,
      issueDate: clampStr(c.issueDate, 20),
      remarks: clampStr(c.remarks, 240),
      bodyText: clampStr(c.bodyText, 2000),
    })),
  };
}

function buildTeacherFields(t: Teacher, docId: string, allowedEmails: string[]) {
  return {
    id: docId,
    name: clampStr(t.name.trim() || 'Teacher', 120),
    subject: clampStr(t.subject.trim() || 'General', 120),
    classes: (t.classes || []).map((c) => clampStr(c, 60)).filter(Boolean).slice(0, 50),
    salary: Math.min(50000000, Math.max(0, Number(t.salary) || 0)),
    phone: clampStr(t.phone, 40),
    cnic: clampStr(t.cnic, 30),
    joiningDate: clampStr(t.joiningDate, 20),
    username: clampStr(t.username, 80),
    password: clampStr(t.password, 120),
    cvDataUrl: clampMediaUrl(t.cvDataUrl),
    cvFileName: clampStr(t.cvFileName, 160),
    allowedEmails,
  };
}

function buildStudentAttFields(a: StudentAttendanceRecord, docId: string, allowedEmails: string[]) {
  return {
    id: docId,
    date: clampStr(a.date || '2026-01-01', 20),
    className: clampStr(a.className || 'Class 1', 60),
    roll: clampStr(a.roll, 40),
    status: a.status,
    allowedEmails,
  };
}

function buildTeacherAttFields(a: TeacherAttendanceRecord, docId: string, allowedEmails: string[]) {
  return {
    id: docId,
    date: clampStr(a.date || '2026-01-01', 20),
    teacherId: clampStr(a.teacherId, 128),
    status: a.status,
    allowedEmails,
  };
}

function buildPeriodicMarkFields(pm: PeriodicMarkRecord, docId: string, allowedEmails: string[]) {
  return {
    id: docId,
    date: clampStr(pm.date || '2026-01-01', 20),
    type: pm.type,
    className: clampStr(pm.className || 'Class 1', 60),
    subject: clampStr(pm.subject || 'Subject', 120),
    totalMarks: Math.min(10000, Math.max(1, Number(pm.totalMarks) || 1)),
    entries: (pm.entries || []).slice(0, 300).map((e) => ({
      roll: clampStr(e.roll, 40),
      marks: Math.max(0, Number(e.marks) || 0),
    })),
    allowedEmails,
  };
}

function buildResultFields(r: ResultRecord, docId: string, allowedEmails: string[]) {
  const tot = Math.max(1, Number(r.total) || 100);
  const obt = Math.min(tot, Math.max(0, Number(r.obtained) || 0));
  return {
    id: docId,
    roll: clampStr(r.roll, 40),
    term: clampStr(r.term || 'Term', 80),
    subject: clampStr(r.subject || 'Subject', 120),
    obtained: obt,
    total: tot,
    date: clampStr(r.date, 20),
    allowedEmails,
  };
}

function buildFeeFields(f: FeeRecord, docId: string, allowedEmails: string[]) {
  return {
    id: docId,
    receiptNo: clampStr(f.receiptNo, 60),
    roll: clampStr(f.roll, 40),
    month: clampStr(f.month || '2026-01', 20),
    amount: Math.min(10000000, Math.max(1, Number(f.amount) || 1)),
    status: f.status,
    date: clampStr(f.date, 20),
    remarks: clampStr(f.remarks, 240),
    allowedEmails,
  };
}

function buildSalaryFields(s: SalaryRecord, docId: string, allowedEmails: string[]) {
  return {
    id: docId,
    slipNo: clampStr(s.slipNo, 60),
    teacherId: clampStr(s.teacherId, 128),
    teacherName: clampStr(s.teacherName || 'Teacher', 120),
    month: clampStr(s.month || '2026-01', 20),
    baseSalary: Math.max(0, Number(s.baseSalary) || 0),
    deductions: Math.max(0, Number(s.deductions) || 0),
    bonus: Math.max(0, Number(s.bonus) || 0),
    netPaid: Math.min(50000000, Math.max(0, Number(s.netPaid) || 0)),
    date: clampStr(s.date, 20),
    remarks: clampStr(s.remarks, 240),
    allowedEmails,
  };
}

function buildCertificateFields(c: CertificateRecord, docId: string, allowedEmails: string[]) {
  return {
    id: docId,
    certNo: clampStr(c.certNo, 60),
    roll: clampStr(c.roll, 40),
    studentName: clampStr(c.studentName || 'Student', 120),
    fatherName: clampStr(c.fatherName, 120),
    className: clampStr(c.className || 'Class 1', 60),
    type: c.type,
    issueDate: clampStr(c.issueDate, 20),
    remarks: clampStr(c.remarks, 240),
    bodyText: clampStr(c.bodyText || 'Certified.', 2000),
    allowedEmails,
  };
}

const INSTITUTE_ALLOWED_KEYS = [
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
  'currency',
  'instituteType',
  'sessions',
  'createdAt',
  'updatedAt',
];

async function upsertDoc(
  path: string,
  createPayload: Record<string, unknown>,
  updatePayload: Record<string, unknown>,
  knownExists?: boolean,
  options?: { currentUserUid?: string; expectedId?: string; allowedKeys?: string[] }
): Promise<void> {
  const ref = doc(firestoreDb, path);
  const currentUserUid = options?.currentUserUid ?? firebaseAuth.currentUser?.uid;
  let snapChecked = false;
  let cachedSnapData: Record<string, unknown> | undefined;

  const loadExistingSnap = async () => {
    try {
      const snap = await getDoc(ref);
      snapChecked = true;
      cachedSnapData = snap.exists() ? (snap.data() as Record<string, unknown>) : undefined;
    } catch {
      // Ignore offline or permission read errors during fallback probe
    }
  };

  try {
    await executeUpsertWithFallback(
      {
        getExists: async () => {
          const snap = await getDoc(ref);
          snapChecked = true;
          cachedSnapData = snap.exists() ? (snap.data() as Record<string, unknown>) : undefined;
          return snap.exists();
        },
        createDoc: async () => {
          if (!snapChecked) {
            await loadExistingSnap();
          }
          const payload = buildExistingDocSetPayload(
            createPayload,
            cachedSnapData,
            currentUserUid,
            serverTimestamp()
          );
          await setDoc(ref, payload);
        },
        updateDoc: async () => {
          const payload = buildExistingDocUpdatePayload(
            updatePayload,
            cachedSnapData,
            currentUserUid,
            serverTimestamp()
          );
          await updateDoc(ref, payload);
        },
      },
      knownExists
    );
  } catch (error) {
    if (!snapChecked) {
      await loadExistingSnap();
    }
    if (cachedSnapData && error instanceof Error) {
      const diagPayload = buildExistingDocSetPayload(
        createPayload,
        cachedSnapData,
        currentUserUid,
        serverTimestamp()
      );
      const diag = summarizeSchemaMismatch(
        cachedSnapData,
        options?.expectedId,
        currentUserUid,
        options?.allowedKeys,
        diagPayload,
        firebaseAuth.currentUser?.email
      );
      const enriched = new Error(`${error.message} ${diag}`);
      (enriched as { code?: string }).code = (error as { code?: string }).code;
      handleFirestoreError(enriched, OperationType.WRITE, path);
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function removeDoc(path: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadSchoolToFirestore(
  rawSchool: SchoolData,
  user: User,
  options?: { forceRebindOwnership?: boolean; isNew?: boolean }
): Promise<SchoolData> {
  const prepared = prepareSchoolForCloudUpload(
    rawSchool,
    user.uid,
    user.email || '',
    options
  );
  const schoolId = prepared.id;
  const knownExistsHint = options?.isNew ? false : undefined;

  return enqueueSchoolSync(schoolId, async () => {
    const ownerUid = prepared.ownerUid || user.uid;
    const ownerEmail = prepared.ownerEmail || (user.email || '').trim().toLowerCase();
    const allowedEmails = normalizeAllowedEmails(prepared.allowedEmails, ownerEmail);
    const instFields = buildInstituteFields(prepared, allowedEmails);
    const instUpdateFields =
      ownerUid === user.uid
        ? instFields
        : (({ allowedEmails: _omit, ...rest }) => rest)(instFields);

    await upsertDoc(
      `institutes/${schoolId}`,
      { id: schoolId, ownerUid, ownerEmail, ...instFields },
      instUpdateFields,
      knownExistsHint,
      {
        currentUserUid: user.uid,
        expectedId: schoolId,
        allowedKeys: INSTITUTE_ALLOWED_KEYS,
      }
    );
    confirmedCloudInstitutes.add(schoolId);

    const subWrites: Promise<void>[] = [];

    for (const s of rawSchool.students) {
      const docId = studentToDocId(s.roll);
      const fields = buildStudentFields(s, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/students/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
      const portalFields = buildStudentPortalFields(rawSchool, s, schoolId, allowedEmails);
      if (portalFields) {
        subWrites.push(
          upsertDoc(
            `studentPortals/${portalFields.id}`,
            { ownerUid, ...portalFields },
            portalFields,
            knownExistsHint
          )
        );
      }
    }

    for (const t of rawSchool.teachers) {
      const docId = toFirestoreDocId(t.id);
      const fields = buildTeacherFields(t, docId, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/teachers/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
    }

    for (const a of rawSchool.studentAttendance) {
      const docId = toFirestoreDocId(a.id);
      const fields = buildStudentAttFields(a, docId, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/studentAttendance/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
    }

    for (const ta of rawSchool.teacherAttendance) {
      const docId = toFirestoreDocId(ta.id);
      const fields = buildTeacherAttFields(ta, docId, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/teacherAttendance/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
    }

    for (const pm of rawSchool.periodicMarks) {
      const docId = toFirestoreDocId(pm.id);
      const fields = buildPeriodicMarkFields(pm, docId, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/periodicMarks/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
    }

    for (const r of rawSchool.results) {
      const docId = toFirestoreDocId(r.id);
      const fields = buildResultFields(r, docId, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/results/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
    }

    for (const f of rawSchool.fees) {
      const docId = toFirestoreDocId(f.id);
      const fields = buildFeeFields(f, docId, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/fees/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
    }

    for (const sal of rawSchool.salaries) {
      const docId = toFirestoreDocId(sal.id);
      const fields = buildSalaryFields(sal, docId, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/salaries/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
    }

    for (const cert of rawSchool.certificates) {
      const docId = toFirestoreDocId(cert.id);
      const fields = buildCertificateFields(cert, docId, allowedEmails);
      subWrites.push(
        upsertDoc(
          `institutes/${schoolId}/certificates/${docId}`,
          { ownerUid, ...fields },
          fields,
          knownExistsHint
        )
      );
    }

    await Promise.all(subWrites);

    return {
      ...rawSchool,
      id: schoolId,
      ownerUid,
      ownerEmail,
      allowedEmails,
    };
  });
}

function diffSubcollection<T>(
  prevItems: T[],
  nextItems: T[],
  getId: (item: T) => string,
  buildFields: (item: T, docId: string) => Record<string, unknown>,
  subPath: string,
  ownerUid: string
): Promise<void>[] {
  const ops: Promise<void>[] = [];
  const prevMap = new Map<string, T>();
  for (const item of prevItems) {
    prevMap.set(getId(item), item);
  }
  const nextIds = new Set<string>();
  for (const item of nextItems) {
    const docId = getId(item);
    nextIds.add(docId);
    const prev = prevMap.get(docId);
    if (!prev || JSON.stringify(prev) !== JSON.stringify(item)) {
      const fields = buildFields(item, docId);
      ops.push(
        upsertDoc(`${subPath}/${docId}`, { ownerUid, ...fields }, fields, Boolean(prev))
      );
    }
  }
  for (const oldId of prevMap.keys()) {
    if (!nextIds.has(oldId)) {
      ops.push(removeDoc(`${subPath}/${oldId}`));
    }
  }
  return ops;
}

export async function syncSchoolDiffToFirestore(
  prev: SchoolData,
  next: SchoolData,
  user: User
): Promise<void> {
  const schoolId = toFirestoreDocId(next.id);
  return enqueueSchoolSync(schoolId, async () => {
    const { ownerUid, ownerEmail, allowedEmails } = resolveOwnership(next, user);

    const ops: Promise<void>[] = [];

    const instFields = buildInstituteFields(next, allowedEmails);
    const prevAllowed = normalizeAllowedEmails(prev.allowedEmails, prev.ownerEmail || ownerEmail);
    const prevInstFields = buildInstituteFields(prev, prevAllowed);
    const instChanged = JSON.stringify(instFields) !== JSON.stringify(prevInstFields);
    const parentConfirmed = confirmedCloudInstitutes.has(schoolId);

    // Ensure parent institute document exists on the server before writing any subcollections or studentPortals
    if (!parentConfirmed || instChanged) {
      const instUpdateFields =
        ownerUid === user.uid
          ? instFields
          : (({ allowedEmails: _omit, ...rest }) => rest)(instFields);
      await upsertDoc(
        `institutes/${schoolId}`,
        { id: schoolId, ownerUid, ownerEmail, ...instFields },
        instUpdateFields,
        parentConfirmed ? true : undefined,
        {
          currentUserUid: user.uid,
          expectedId: schoolId,
          allowedKeys: INSTITUTE_ALLOWED_KEYS,
        }
      );
      confirmedCloudInstitutes.add(schoolId);
    }

  ops.push(
    ...diffSubcollection(
      prev.students,
      next.students,
      (s) => studentToDocId(s.roll),
      (s) => buildStudentFields(s, allowedEmails),
      `institutes/${schoolId}/students`,
      ownerUid
    ),
    ...diffSubcollection(
      prev.teachers,
      next.teachers,
      (t) => toFirestoreDocId(t.id),
      (t, id) => buildTeacherFields(t, id, allowedEmails),
      `institutes/${schoolId}/teachers`,
      ownerUid
    ),
    ...diffSubcollection(
      prev.studentAttendance,
      next.studentAttendance,
      (a) => toFirestoreDocId(a.id),
      (a, id) => buildStudentAttFields(a, id, allowedEmails),
      `institutes/${schoolId}/studentAttendance`,
      ownerUid
    ),
    ...diffSubcollection(
      prev.teacherAttendance,
      next.teacherAttendance,
      (a) => toFirestoreDocId(a.id),
      (a, id) => buildTeacherAttFields(a, id, allowedEmails),
      `institutes/${schoolId}/teacherAttendance`,
      ownerUid
    ),
    ...diffSubcollection(
      prev.periodicMarks,
      next.periodicMarks,
      (pm) => toFirestoreDocId(pm.id),
      (pm, id) => buildPeriodicMarkFields(pm, id, allowedEmails),
      `institutes/${schoolId}/periodicMarks`,
      ownerUid
    ),
    ...diffSubcollection(
      prev.results,
      next.results,
      (r) => toFirestoreDocId(r.id),
      (r, id) => buildResultFields(r, id, allowedEmails),
      `institutes/${schoolId}/results`,
      ownerUid
    ),
    ...diffSubcollection(
      prev.fees,
      next.fees,
      (f) => toFirestoreDocId(f.id),
      (f, id) => buildFeeFields(f, id, allowedEmails),
      `institutes/${schoolId}/fees`,
      ownerUid
    ),
    ...diffSubcollection(
      prev.salaries,
      next.salaries,
      (s) => toFirestoreDocId(s.id),
      (s, id) => buildSalaryFields(s, id, allowedEmails),
      `institutes/${schoolId}/salaries`,
      ownerUid
    ),
    ...diffSubcollection(
      prev.certificates,
      next.certificates,
      (c) => toFirestoreDocId(c.id),
      (c, id) => buildCertificateFields(c, id, allowedEmails),
      `institutes/${schoolId}/certificates`,
      ownerUid
    )
  );

  // Sync scoped read-only student portal documents when any student record, marks, attendance, fees, certs, or profile changes
  const prevPortalMap = new Map<string, ReturnType<typeof buildStudentPortalFields>>();
  for (const s of prev.students) {
    const pf = buildStudentPortalFields(prev, s, schoolId, prevAllowed);
    if (pf) prevPortalMap.set(pf.id, pf);
  }
  const nextPortalMap = new Map<string, NonNullable<ReturnType<typeof buildStudentPortalFields>>>();
  for (const s of next.students) {
    const pf = buildStudentPortalFields(next, s, schoolId, allowedEmails);
    if (pf) nextPortalMap.set(pf.id, pf);
  }
  for (const [portalId, nextFields] of nextPortalMap.entries()) {
    const prevFields = prevPortalMap.get(portalId);
    if (!prevFields || JSON.stringify(prevFields) !== JSON.stringify(nextFields)) {
      ops.push(
        upsertDoc(
          `studentPortals/${portalId}`,
          { ownerUid, ...nextFields },
          nextFields,
          Boolean(prevFields)
        )
      );
    }
  }
  for (const oldPortalId of prevPortalMap.keys()) {
    if (!nextPortalMap.has(oldPortalId)) {
      ops.push(removeDoc(`studentPortals/${oldPortalId}`));
    }
  }

    await Promise.all(ops);
  });
}

const SUBCOLLECTIONS = [
  'students',
  'teachers',
  'studentAttendance',
  'teacherAttendance',
  'periodicMarks',
  'results',
  'fees',
  'salaries',
  'certificates',
] as const;

export async function propagateAllowedEmails(
  school: SchoolData,
  nextRawEmails: string[],
  user: User
): Promise<string[]> {
  const schoolId = toFirestoreDocId(school.id);
  return enqueueSchoolSync(schoolId, async () => {
    const { ownerUid, ownerEmail } = resolveOwnership(school, user);
    const normalized = normalizeAllowedEmails(nextRawEmails, ownerEmail);

    const instFields = buildInstituteFields(
      { ...school, allowedEmails: normalized },
      normalized
    );
    const instUpdateFields =
      ownerUid === user.uid
        ? instFields
        : (({ allowedEmails: _omit, ...rest }) => rest)(instFields);

    // Ensure the parent institute document exists and has valid required metadata before batch-updating children
    await upsertDoc(
      `institutes/${schoolId}`,
      { id: schoolId, ownerUid, ownerEmail, ...instFields },
      instUpdateFields,
      undefined,
      {
        currentUserUid: user.uid,
        expectedId: schoolId,
        allowedKeys: INSTITUTE_ALLOWED_KEYS,
      }
    );
    confirmedCloudInstitutes.add(schoolId);

    const healPayloadsByPath = new Map<string, Record<string, unknown>>();
    for (const s of school.students) {
      const stuId = studentToDocId(s.roll);
      healPayloadsByPath.set(
        `institutes/${schoolId}/students/${stuId}`,
        buildStudentFields(s, normalized)
      );
      const pf = buildStudentPortalFields(school, s, schoolId, normalized);
      if (pf) {
        healPayloadsByPath.set(`studentPortals/${pf.id}`, pf);
      }
    }
    for (const t of school.teachers) {
      const docId = toFirestoreDocId(t.id);
      healPayloadsByPath.set(
        `institutes/${schoolId}/teachers/${docId}`,
        buildTeacherFields(t, docId, normalized)
      );
    }
    for (const a of school.studentAttendance) {
      const docId = toFirestoreDocId(a.id);
      healPayloadsByPath.set(
        `institutes/${schoolId}/studentAttendance/${docId}`,
        buildStudentAttFields(a, docId, normalized)
      );
    }
    for (const ta of school.teacherAttendance) {
      const docId = toFirestoreDocId(ta.id);
      healPayloadsByPath.set(
        `institutes/${schoolId}/teacherAttendance/${docId}`,
        buildTeacherAttFields(ta, docId, normalized)
      );
    }
    for (const pm of school.periodicMarks) {
      const docId = toFirestoreDocId(pm.id);
      healPayloadsByPath.set(
        `institutes/${schoolId}/periodicMarks/${docId}`,
        buildPeriodicMarkFields(pm, docId, normalized)
      );
    }
    for (const r of school.results) {
      const docId = toFirestoreDocId(r.id);
      healPayloadsByPath.set(
        `institutes/${schoolId}/results/${docId}`,
        buildResultFields(r, docId, normalized)
      );
    }
    for (const f of school.fees) {
      const docId = toFirestoreDocId(f.id);
      healPayloadsByPath.set(
        `institutes/${schoolId}/fees/${docId}`,
        buildFeeFields(f, docId, normalized)
      );
    }
    for (const sal of school.salaries) {
      const docId = toFirestoreDocId(sal.id);
      healPayloadsByPath.set(
        `institutes/${schoolId}/salaries/${docId}`,
        buildSalaryFields(sal, docId, normalized)
      );
    }
    for (const cert of school.certificates) {
      const docId = toFirestoreDocId(cert.id);
      healPayloadsByPath.set(
        `institutes/${schoolId}/certificates/${docId}`,
        buildCertificateFields(cert, docId, normalized)
      );
    }

    const refsToUpdate: ReturnType<typeof doc>[] = [];

    for (const sub of SUBCOLLECTIONS) {
      const path = `institutes/${schoolId}/${sub}`;
      try {
        const q = query(
          collection(firestoreDb, path),
          where('ownerUid', '==', ownerUid)
        );
        const snap = await getDocs(q);
        snap.forEach((d) => {
          refsToUpdate.push(doc(firestoreDb, `${path}/${d.id}`));
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }

    try {
      const portalSnap = await getDocs(
        query(
          collection(firestoreDb, 'studentPortals'),
          where('schoolId', '==', schoolId),
          where('ownerUid', '==', ownerUid)
        )
      );
      portalSnap.forEach((d) => {
        refsToUpdate.push(doc(firestoreDb, `studentPortals/${d.id}`));
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'studentPortals');
    }

    for (let i = 0; i < refsToUpdate.length; i += 400) {
      const chunk = refsToUpdate.slice(i, i + 400);
      const batch = writeBatch(firestoreDb);
      for (const ref of chunk) {
        batch.update(ref, {
          allowedEmails: normalized,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch {
        for (const ref of chunk) {
          try {
            await updateDoc(ref, {
              allowedEmails: normalized,
              updatedAt: serverTimestamp(),
            });
          } catch (singleErr) {
            const healFields = healPayloadsByPath.get(ref.path);
            if (healFields) {
              await upsertDoc(
                ref.path,
                { ownerUid, ...healFields },
                healFields,
                true,
                { currentUserUid: user.uid }
              );
            } else {
              handleFirestoreError(singleErr, OperationType.UPDATE, ref.path);
            }
          }
        }
      }
    }

    return normalized;
  });
}

interface InstituteParts {
  base?: Partial<SchoolData>;
  students: Student[];
  teachers: Teacher[];
  studentAttendance: StudentAttendanceRecord[];
  teacherAttendance: TeacherAttendanceRecord[];
  periodicMarks: PeriodicMarkRecord[];
  results: ResultRecord[];
  fees: FeeRecord[];
  salaries: SalaryRecord[];
  certificates: CertificateRecord[];
}

export function subscribeCloudInstitutes(
  user: User,
  onSchoolsUpdate: (schools: Record<string, SchoolData>) => void,
  onError?: (error: unknown) => void
): () => void {
  const tokenEmail = (user.email || '').trim();
  const userEmailLower = tokenEmail.toLowerCase();
  if (!tokenEmail) {
    onSchoolsUpdate({});
    return () => undefined;
  }

  const partsBySchool = new Map<string, InstituteParts>();
  const subUnsubsBySchool = new Map<string, Unsubscribe[]>();
  const ownedDocs = new Map<string, Partial<SchoolData>>();
  const sharedDocs = new Map<string, Partial<SchoolData>>();

  const emitCombined = () => {
    const combined: Record<string, SchoolData> = {};
    for (const [id, parts] of partsBySchool.entries()) {
      if (!parts.base) continue;
      combined[id] = normalizeSchoolData(
        {
          ...parts.base,
          id,
          students: parts.students,
          teachers: parts.teachers,
          studentAttendance: parts.studentAttendance,
          teacherAttendance: parts.teacherAttendance,
          periodicMarks: parts.periodicMarks,
          results: parts.results,
          fees: parts.fees,
          salaries: parts.salaries,
          certificates: parts.certificates,
        },
        id
      );
    }
    onSchoolsUpdate(combined);
  };

  const attachSubListeners = (schoolId: string, isOwner: boolean) => {
    if (subUnsubsBySchool.has(schoolId)) return;
    const unsubs: Unsubscribe[] = [];

    const listenSub = <T>(
      subName: keyof Omit<InstituteParts, 'base'>,
      mapDoc: (data: Record<string, unknown>, id: string) => T
    ) => {
      const path = `institutes/${schoolId}/${subName}`;
      const q = isOwner
        ? query(collection(firestoreDb, path), where('ownerUid', '==', user.uid))
        : query(collection(firestoreDb, path), where('allowedEmails', 'array-contains', tokenEmail));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const parts = partsBySchool.get(schoolId);
          if (!parts) return;
          const items = snap.docs.map((d) =>
            mapDoc(d.data() as Record<string, unknown>, d.id)
          );
          (parts[subName] as T[]) = items;
          emitCombined();
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, path);
          } catch (wrapped) {
            onError?.(wrapped);
            throw wrapped;
          }
        }
      );
      unsubs.push(unsub);
    };

    listenSub<Student>('students', (data) => ({
      roll: String(data.roll ?? ''),
      name: String(data.name ?? ''),
      fatherName: String(data.fatherName ?? ''),
      className: String(data.className ?? 'Class 1'),
      section: String(data.section ?? 'A'),
      gender: (data.gender as Student['gender']) || 'Male',
      dob: String(data.dob ?? ''),
      phone: String(data.phone ?? ''),
      address: String(data.address ?? ''),
      cnic: String(data.cnic ?? ''),
      monthlyFee: Number(data.monthlyFee ?? 0),
      admissionDate: String(data.admissionDate ?? ''),
      status: (data.status as Student['status']) || 'Active',
      portalPassword: data.portalPassword ? String(data.portalPassword) : undefined,
      portalEmail: data.portalEmail ? normalizeEmail(String(data.portalEmail)) || undefined : undefined,
      bFormDataUrl: data.bFormDataUrl ? String(data.bFormDataUrl) : undefined,
      bFormFileName: data.bFormFileName ? String(data.bFormFileName) : undefined,
    }));

    listenSub<Teacher>('teachers', (data, id) => ({
      id: String(data.id ?? id),
      name: String(data.name ?? ''),
      subject: String(data.subject ?? ''),
      classes: Array.isArray(data.classes) ? data.classes.map(String) : [],
      salary: Number(data.salary ?? 0),
      phone: String(data.phone ?? ''),
      cnic: String(data.cnic ?? ''),
      joiningDate: String(data.joiningDate ?? ''),
      username: String(data.username ?? ''),
      password: String(data.password ?? ''),
      cvDataUrl: data.cvDataUrl ? String(data.cvDataUrl) : undefined,
      cvFileName: data.cvFileName ? String(data.cvFileName) : undefined,
    }));

    listenSub<StudentAttendanceRecord>('studentAttendance', (data, id) => ({
      id: String(data.id ?? id),
      date: String(data.date ?? ''),
      className: String(data.className ?? ''),
      roll: String(data.roll ?? ''),
      status: (data.status as StudentAttendanceRecord['status']) || 'Present',
    }));

    listenSub<TeacherAttendanceRecord>('teacherAttendance', (data, id) => ({
      id: String(data.id ?? id),
      date: String(data.date ?? ''),
      teacherId: String(data.teacherId ?? ''),
      status: (data.status as TeacherAttendanceRecord['status']) || 'Present',
    }));

    listenSub<PeriodicMarkRecord>('periodicMarks', (data, id) => ({
      id: String(data.id ?? id),
      date: String(data.date ?? ''),
      type: (data.type as PeriodicMarkRecord['type']) || 'Daily',
      className: String(data.className ?? ''),
      subject: String(data.subject ?? ''),
      totalMarks: Number(data.totalMarks ?? 50),
      entries: Array.isArray(data.entries)
        ? (data.entries as { roll: string; marks: number }[]).map((e) => ({
            roll: String(e.roll ?? ''),
            marks: Number(e.marks ?? 0),
          }))
        : [],
    }));

    listenSub<ResultRecord>('results', (data, id) => ({
      id: String(data.id ?? id),
      roll: String(data.roll ?? ''),
      term: String(data.term ?? ''),
      subject: String(data.subject ?? ''),
      obtained: Number(data.obtained ?? 0),
      total: Number(data.total ?? 100),
      date: String(data.date ?? ''),
    }));

    listenSub<FeeRecord>('fees', (data, id) => ({
      id: String(data.id ?? id),
      receiptNo: String(data.receiptNo ?? ''),
      roll: String(data.roll ?? ''),
      month: String(data.month ?? ''),
      amount: Number(data.amount ?? 0),
      status: (data.status as FeeRecord['status']) || 'Paid',
      date: String(data.date ?? ''),
      remarks: String(data.remarks ?? ''),
    }));

    listenSub<SalaryRecord>('salaries', (data, id) => ({
      id: String(data.id ?? id),
      slipNo: String(data.slipNo ?? ''),
      teacherId: String(data.teacherId ?? ''),
      teacherName: String(data.teacherName ?? ''),
      month: String(data.month ?? ''),
      baseSalary: Number(data.baseSalary ?? 0),
      deductions: Number(data.deductions ?? 0),
      bonus: Number(data.bonus ?? 0),
      netPaid: Number(data.netPaid ?? 0),
      date: String(data.date ?? ''),
      remarks: String(data.remarks ?? ''),
    }));

    listenSub<CertificateRecord>('certificates', (data, id) => ({
      id: String(data.id ?? id),
      certNo: String(data.certNo ?? ''),
      roll: String(data.roll ?? ''),
      studentName: String(data.studentName ?? ''),
      fatherName: String(data.fatherName ?? ''),
      className: String(data.className ?? ''),
      type: (data.type as CertificateRecord['type']) || 'Bonafide Certificate',
      issueDate: String(data.issueDate ?? ''),
      remarks: String(data.remarks ?? ''),
      bodyText: String(data.bodyText ?? ''),
    }));

    subUnsubsBySchool.set(schoolId, unsubs);
  };

  const reconcileSchools = () => {
    const mergedDocs = new Map<string, Partial<SchoolData>>();
    for (const [id, raw] of sharedDocs.entries()) {
      mergedDocs.set(id, raw);
    }
    for (const [id, raw] of ownedDocs.entries()) {
      mergedDocs.set(id, raw);
    }

    for (const [schoolId, raw] of mergedDocs.entries()) {
      const existing = partsBySchool.get(schoolId) || {
        students: [],
        teachers: [],
        studentAttendance: [],
        teacherAttendance: [],
        periodicMarks: [],
        results: [],
        fees: [],
        salaries: [],
        certificates: [],
      };
      existing.base = {
        ...raw,
        profile: raw.profile
          ? {
              ...raw.profile,
              logoDataUrl: raw.profile.logoDataUrl || undefined,
            }
          : undefined,
      };
      partsBySchool.set(schoolId, existing);
      const isOwner = ownedDocs.has(schoolId) || raw.ownerUid === user.uid;
      attachSubListeners(schoolId, isOwner);
    }

    for (const [id, unsubs] of subUnsubsBySchool.entries()) {
      if (!mergedDocs.has(id)) {
        unsubs.forEach((u) => u());
        subUnsubsBySchool.delete(id);
        partsBySchool.delete(id);
        confirmedCloudInstitutes.delete(id);
      }
    }

    emitCombined();
  };

  const ownedQuery = query(
    collection(firestoreDb, 'institutes'),
    where('ownerUid', '==', user.uid)
  );
  const sharedQuery = query(
    collection(firestoreDb, 'institutes'),
    where('allowedEmails', 'array-contains', tokenEmail)
  );

  const ownedUnsub = onSnapshot(
    ownedQuery,
    (snap) => {
      ownedDocs.clear();
      for (const docSnap of snap.docs) {
        const schoolId = docSnap.id;
        if (!docSnap.metadata.fromCache) {
          confirmedCloudInstitutes.add(schoolId);
        }
        ownedDocs.set(schoolId, docSnap.data() as Partial<SchoolData>);
      }
      reconcileSchools();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'institutes');
      } catch (wrapped) {
        onError?.(wrapped);
        throw wrapped;
      }
    }
  );

  const sharedUnsub = onSnapshot(
    sharedQuery,
    (snap) => {
      sharedDocs.clear();
      for (const docSnap of snap.docs) {
        const schoolId = docSnap.id;
        if (!docSnap.metadata.fromCache) {
          confirmedCloudInstitutes.add(schoolId);
        }
        sharedDocs.set(schoolId, docSnap.data() as Partial<SchoolData>);
      }
      reconcileSchools();
    },
    (error) => {
      if (userEmailLower !== tokenEmail) {
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, 'institutes');
      } catch (wrapped) {
        onError?.(wrapped);
        throw wrapped;
      }
    }
  );

  return () => {
    ownedUnsub();
    sharedUnsub();
    for (const unsubs of subUnsubsBySchool.values()) {
      unsubs.forEach((u) => u());
    }
    subUnsubsBySchool.clear();
  };
}

export function subscribeStudentPortals(
  user: User,
  onPortalsUpdate: (portals: StudentPortalSyncRecord[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const tokenEmail = (user.email || '').trim();
  const userEmail = normalizeEmail(tokenEmail);
  if (!tokenEmail || !userEmail) {
    onPortalsUpdate([]);
    return () => undefined;
  }

  const portalQuery = query(
    collection(firestoreDb, 'studentPortals'),
    where('portalEmail', '==', tokenEmail)
  );

  return onSnapshot(
    portalQuery,
    (snap) => {
      const portals: StudentPortalSyncRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const prof = (d.instituteProfile || {}) as Record<string, unknown>;
        const st = (d.student || {}) as Record<string, unknown>;
        return {
          id: String(d.id ?? docSnap.id),
          schoolId: String(d.schoolId ?? ''),
          portalEmail: normalizeEmail(String(d.portalEmail ?? userEmail)),
          instituteProfile: {
            name: String(prof.name ?? 'Registered Institute'),
            tagline: String(prof.tagline ?? ''),
            address: String(prof.address ?? ''),
            phone: String(prof.phone ?? ''),
            email: String(prof.email ?? ''),
            principalName: String(prof.principalName ?? 'Principal'),
            logoDataUrl: prof.logoDataUrl ? String(prof.logoDataUrl) : undefined,
          },
          currency: getSchoolCurrency(d.currency ? String(d.currency) : undefined),
          sessions: ensureDefaultSessions(
            Array.isArray(d.sessions) ? (d.sessions as SchoolData['sessions']) : undefined
          ),
          student: {
            roll: String(st.roll ?? ''),
            name: String(st.name ?? 'Student'),
            fatherName: String(st.fatherName ?? ''),
            className: String(st.className ?? 'Class 1'),
            section: String(st.section ?? 'A'),
            gender: (st.gender as Student['gender']) || 'Male',
            dob: String(st.dob ?? ''),
            phone: String(st.phone ?? ''),
            address: String(st.address ?? ''),
            cnic: String(st.cnic ?? ''),
            monthlyFee: Number(st.monthlyFee ?? 0),
            admissionDate: String(st.admissionDate ?? ''),
            status: (st.status as Student['status']) || 'Active',
            portalEmail: normalizeEmail(String(st.portalEmail ?? userEmail)),
            bFormDataUrl: st.bFormDataUrl ? String(st.bFormDataUrl) : undefined,
            bFormFileName: st.bFormFileName ? String(st.bFormFileName) : undefined,
          },
          studentAttendance: Array.isArray(d.studentAttendance)
            ? (d.studentAttendance as StudentAttendanceRecord[])
            : [],
          periodicMarks: Array.isArray(d.periodicMarks)
            ? (d.periodicMarks as PeriodicMarkRecord[])
            : [],
          results: Array.isArray(d.results) ? (d.results as ResultRecord[]) : [],
          fees: Array.isArray(d.fees) ? (d.fees as FeeRecord[]) : [],
          certificates: Array.isArray(d.certificates)
            ? (d.certificates as CertificateRecord[])
            : [],
        };
      });
      onPortalsUpdate(portals);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'studentPortals');
      } catch (wrapped) {
        onError?.(wrapped);
        throw wrapped;
      }
    }
  );
}
