import type {
  CertificateRecord,
  InstituteType,
  PeriodicMarkRecord,
  PeriodicTestType,
  ResultRecord,
  SalaryRecord,
  SchoolData,
  SessionRecord,
  Student,
  StudentPortalSyncRecord,
  Teacher,
  TeacherAttendanceRecord,
} from '../types/erp';

export const DEFAULT_CLASSES = [
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
];

export const DEFAULT_SECTIONS = ['A', 'B', 'C'];

export const DEFAULT_SUBJECTS = [
  'English',
  'Mathematics',
  'Science',
  'Urdu',
  'Islamiyat',
  'Computer Science',
  'Physics',
  'Chemistry',
];

export const DEFAULT_TERMS = ['Mid Term 2026', 'Final Term 2026'];

export const DEFAULT_MONTHLY_FEE = 5000;

export const DEFAULT_CURRENCY = 'PKR';

export const SUPPORTED_CURRENCIES = [
  'PKR',
  'USD',
  'INR',
  'GBP',
  'EUR',
  'AED',
  'SAR',
  'CAD',
  'AUD',
  'MYR',
  'BDT',
] as const;

export function getSchoolCurrency(currency?: string | null): string {
  const clean = String(currency ?? '')
    .trim()
    .toUpperCase()
    .slice(0, 12);
  return clean || DEFAULT_CURRENCY;
}

export function formatMoney(amount: number, currency?: string | null): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return `${getSchoolCurrency(currency)} ${safe.toLocaleString()}`;
}

export interface InstitutePreset {
  key: InstituteType;
  label: string;
  description: string;
  defaultTagline: string;
  classes: string[];
  sections: string[];
  subjects: string[];
  terms: string[];
  defaultMonthlyFee: number;
}

export const INSTITUTE_PRESETS: Record<InstituteType, InstitutePreset> = {
  k10: {
    key: 'k10',
    label: 'High School (Grades 1–10)',
    description: 'Class 1 through Class 10 with standard science & arts subjects',
    defaultTagline: 'Academic Excellence & Character',
    classes: [...DEFAULT_CLASSES],
    sections: ['A', 'B', 'C'],
    subjects: [...DEFAULT_SUBJECTS],
    terms: ['Mid Term 2026', 'Final Term 2026'],
    defaultMonthlyFee: 5000,
  },
  montessori: {
    key: 'montessori',
    label: 'Montessori & Preschool',
    description: 'Playgroup, Nursery, Prep / KG levels with early-learning subjects',
    defaultTagline: 'Early Childhood Learning & Care',
    classes: ['Playgroup', 'Nursery', 'KG-1', 'KG-2'],
    sections: ['Rose', 'Tulip', 'Daisy'],
    subjects: ['English Phonics', 'Numbers', 'General Knowledge', 'Art & Craft', 'Urdu'],
    terms: ['Term 1', 'Term 2', 'Annual Evaluation'],
    defaultMonthlyFee: 4500,
  },
  primary: {
    key: 'primary',
    label: 'Primary School (Grades 1–5)',
    description: 'Elementary grades 1 to 5 with foundational core subjects',
    defaultTagline: 'Building Strong Foundations',
    classes: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'],
    sections: ['A', 'B'],
    subjects: ['English', 'Mathematics', 'Science', 'Social Studies', 'Urdu', 'Islamiyat'],
    terms: ['First Term', 'Mid Term', 'Final Term'],
    defaultMonthlyFee: 4000,
  },
  k12: {
    key: 'k12',
    label: 'Senior Secondary / K-12',
    description: 'Full Grade 1 to Grade 12 school with senior science & humanities tracks',
    defaultTagline: 'Preparing Future Leaders',
    classes: [
      'Grade 1',
      'Grade 2',
      'Grade 3',
      'Grade 4',
      'Grade 5',
      'Grade 6',
      'Grade 7',
      'Grade 8',
      'Grade 9',
      'Grade 10',
      'Grade 11',
      'Grade 12',
    ],
    sections: ['A', 'B', 'Science', 'Humanities'],
    subjects: [
      'English',
      'Mathematics',
      'Physics',
      'Chemistry',
      'Biology',
      'Computer Science',
      'Pakistan Studies',
      'Urdu',
    ],
    terms: ['First Term', 'Mid Term', 'Pre-Board', 'Final Term'],
    defaultMonthlyFee: 6500,
  },
  college: {
    key: 'college',
    label: 'College / Higher Education',
    description: 'Intermediate & undergraduate year/semester structure',
    defaultTagline: 'Higher Education & Research',
    classes: ['1st Year', '2nd Year', 'BS Year 1', 'BS Year 2', 'BS Year 3', 'BS Year 4'],
    sections: ['Morning', 'Evening'],
    subjects: [
      'English',
      'Mathematics',
      'Physics',
      'Chemistry',
      'Computer Science',
      'Economics',
      'Accounting',
    ],
    terms: ['Semester 1', 'Mid Term', 'Semester 2', 'Final Exam'],
    defaultMonthlyFee: 12000,
  },
  academy: {
    key: 'academy',
    label: 'Coaching & Tuition Academy',
    description: 'Test-prep batches, evening tuition groups, and mock test phases',
    defaultTagline: 'Focused Coaching & Test Preparation',
    classes: ['Batch A (Matric)', 'Batch B (Inter)', 'Batch C (Entry Test)', 'Foundation Batch'],
    sections: ['Morning', 'Afternoon', 'Evening'],
    subjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'Computer Science'],
    terms: ['Phase 1 Assessment', 'Phase 2 Assessment', 'Grand Mock'],
    defaultMonthlyFee: 6000,
  },
  madrasa: {
    key: 'madrasa',
    label: 'Seminary / Madrasa',
    description: 'Nazra, Hifz, Tajweed & Dars-e-Nizami levels',
    defaultTagline: 'Sacred Knowledge & Moral Excellence',
    classes: [
      'Nazra',
      'Hifz-ul-Quran',
      'Tajweed',
      'Dars-e-Nizami Year 1',
      'Dars-e-Nizami Year 2',
      'Dars-e-Nizami Year 3',
    ],
    sections: ['Morning', 'Evening'],
    subjects: ['Quran & Tajweed', 'Hifz Revision', 'Arabic Grammar', 'Fiqh', 'Hadith', 'Urdu', 'English'],
    terms: ['Quarterly Review', 'Half-Yearly Exam', 'Annual Exam'],
    defaultMonthlyFee: 2500,
  },
};

export const INSTITUTE_PRESET_LIST: InstitutePreset[] = Object.values(INSTITUTE_PRESETS);

export function renameSchoolClass(
  school: SchoolData,
  oldName: string,
  newName: string
): { ok: boolean; error?: string; school: SchoolData } {
  const trimmed = newName.trim();
  if (!trimmed) {
    return { ok: false, error: 'Class name cannot be empty.', school };
  }
  const oldLower = oldName.trim().toLowerCase();
  const newLower = trimmed.toLowerCase();
  if (
    oldLower !== newLower &&
    school.classes.some((c) => c.trim().toLowerCase() === newLower)
  ) {
    return { ok: false, error: `Class "${trimmed}" already exists.`, school };
  }
  if (oldName === trimmed) {
    return { ok: true, school };
  }
  return {
    ok: true,
    school: {
      ...school,
      classes: school.classes.map((c) =>
        c.trim().toLowerCase() === oldLower ? trimmed : c
      ),
      students: school.students.map((s) =>
        s.className.trim().toLowerCase() === oldLower
          ? { ...s, className: trimmed }
          : s
      ),
      teachers: school.teachers.map((t) => ({
        ...t,
        classes: t.classes.map((c) =>
          c.trim().toLowerCase() === oldLower ? trimmed : c
        ),
      })),
      studentAttendance: school.studentAttendance.map((a) =>
        a.className.trim().toLowerCase() === oldLower
          ? { ...a, className: trimmed }
          : a
      ),
      periodicMarks: school.periodicMarks.map((pm) =>
        pm.className.trim().toLowerCase() === oldLower
          ? { ...pm, className: trimmed }
          : pm
      ),
      certificates: school.certificates.map((cert) =>
        cert.className.trim().toLowerCase() === oldLower
          ? { ...cert, className: trimmed }
          : cert
      ),
    },
  };
}

export function removeSchoolClass(
  school: SchoolData,
  className: string
): { ok: boolean; error?: string; school: SchoolData } {
  if (school.classes.length <= 1) {
    return { ok: false, error: 'At least one class must remain configured.', school };
  }
  const targetLower = className.trim().toLowerCase();
  const assignedStudents = school.students.filter(
    (s) => s.className.trim().toLowerCase() === targetLower
  ).length;
  if (assignedStudents > 0) {
    return {
      ok: false,
      error: `Cannot remove "${className}" while ${assignedStudents} ${
        assignedStudents === 1 ? 'student is' : 'students are'
      } assigned to it.`,
      school,
    };
  }
  return {
    ok: true,
    school: {
      ...school,
      classes: school.classes.filter((c) => c.trim().toLowerCase() !== targetLower),
      teachers: school.teachers.map((t) => ({
        ...t,
        classes: t.classes.filter((c) => c.trim().toLowerCase() !== targetLower),
      })),
    },
  };
}

export function reorderSchoolClass(
  classes: string[],
  index: number,
  direction: 'up' | 'down'
): string[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= classes.length || targetIndex < 0 || targetIndex >= classes.length) {
    return classes;
  }
  const next = [...classes];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export function normRoll(roll: string | number | undefined | null): string {
  return String(roll ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function suggestNextRoll(students: Student[]): string {
  let maxNum = 1000;
  for (const s of students) {
    const digits = String(s.roll).match(/\d+/g);
    if (digits) {
      const n = parseInt(digits[digits.length - 1], 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return String(maxNum + 1);
}

export function isRollUnique(
  students: Student[],
  candidateRoll: string,
  editingOriginalRoll?: string | null
): boolean {
  const target = normRoll(candidateRoll);
  if (!target) return false;
  const orig = editingOriginalRoll ? normRoll(editingOriginalRoll) : '';
  return !students.some((s) => {
    const existing = normRoll(s.roll);
    if (orig && existing === orig) return false;
    return existing === target;
  });
}

export function migrateStudentRoll(
  school: SchoolData,
  oldRoll: string,
  newRoll: string
): SchoolData {
  const oldNorm = normRoll(oldRoll);
  const trimmedNew = newRoll.trim();
  if (!oldNorm || !trimmedNew || oldNorm === normRoll(trimmedNew)) {
    return school;
  }

  return {
    ...school,
    fees: school.fees.map((f) =>
      normRoll(f.roll) === oldNorm ? { ...f, roll: trimmedNew } : f
    ),
    results: school.results.map((r) =>
      normRoll(r.roll) === oldNorm ? { ...r, roll: trimmedNew } : r
    ),
    certificates: school.certificates.map((c) =>
      normRoll(c.roll) === oldNorm ? { ...c, roll: trimmedNew } : c
    ),
    studentAttendance: school.studentAttendance.map((a) =>
      normRoll(a.roll) === oldNorm ? { ...a, roll: trimmedNew } : a
    ),
    periodicMarks: school.periodicMarks.map((pm) => ({
      ...pm,
      entries: pm.entries.map((e) =>
        normRoll(e.roll) === oldNorm ? { ...e, roll: trimmedNew } : e
      ),
    })),
  };
}

export function validateCnic(value: string): boolean {
  const cleaned = value.replace(/[-\s]/g, '');
  if (!cleaned) return true; // Optional unless provided, or validated when present
  return /^\d{13}$/.test(cleaned);
}

export function formatCnic(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function validateMarkEntry(
  raw: string | number,
  totalMarks: number
): { valid: boolean; value?: number; error?: string } {
  const str = String(raw).trim();
  if (str === '') return { valid: true, value: undefined };
  const num = Number(str);
  if (!Number.isFinite(num) || Number.isNaN(num)) {
    return { valid: false, error: `"${str}" is not a valid number.` };
  }
  if (num < 0) {
    return { valid: false, error: `Marks (${num}) cannot be negative.` };
  }
  if (num > totalMarks) {
    return { valid: false, error: `Marks (${num}) cannot exceed total (${totalMarks}).` };
  }
  return { valid: true, value: num };
}

export interface ParsedCsvMarkRow {
  roll: string;
  subject?: string;
  marks: number;
  total?: number;
}

export interface CsvParseResult {
  rows: ParsedCsvMarkRow[];
  detectedSubject?: string;
  detectedTotal?: number;
  errors: string[];
}

export function parseMarksCsv(
  csvText: string,
  defaultTotal = 100
): CsvParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedCsvMarkRow[] = [];
  const errors: string[] = [];
  let detectedSubject: string | undefined;
  let detectedTotal: number | undefined;

  if (lines.length === 0) {
    return { rows, errors: ['CSV content is empty.'] };
  }

  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 2) {
      errors.push(`Line ${i + 1}: expected at least 2 columns.`);
      continue;
    }

    // Detect 4-column format: roll,subject,marks,total vs 2-column: roll,marks
    const isFourCol = cols.length >= 3;
    const rawMarkStr = isFourCol ? cols[2] : cols[1];
    const parsedMark = Number(rawMarkStr);

    // Header row detection on line 0: if mark column is non-numeric
    if (i === 0 && (rawMarkStr === '' || Number.isNaN(parsedMark))) {
      continue;
    }

    const roll = cols[0];
    if (!roll) {
      errors.push(`Line ${i + 1}: missing roll number.`);
      continue;
    }

    let rowTotal = defaultTotal;
    if (isFourCol && cols[3] !== undefined && cols[3] !== '') {
      const t = Number(cols[3]);
      if (!Number.isFinite(t) || t <= 0) {
        errors.push(`Line ${i + 1} (Roll ${roll}): invalid total marks "${cols[3]}".`);
        continue;
      }
      rowTotal = t;
      if (detectedTotal === undefined) detectedTotal = t;
    }

    const check = validateMarkEntry(rawMarkStr, rowTotal);
    if (!check.valid || check.value === undefined) {
      errors.push(`Line ${i + 1} (Roll ${roll}): ${check.error || 'missing marks'}`);
      continue;
    }

    const subject = isFourCol && cols[1] ? cols[1] : undefined;
    if (subject && !detectedSubject) detectedSubject = subject;

    rows.push({
      roll,
      subject,
      marks: check.value,
      total: isFourCol ? rowTotal : undefined,
    });
  }

  return { rows, detectedSubject, detectedTotal, errors };
}

export function parseClassesFromText(text: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of text.split(',')) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase());
      result.push(trimmed);
    }
  }
  return result;
}

export function syncClassesFromCheckboxes(
  currentText: string,
  toggledClass: string,
  checked: boolean,
  knownClasses: string[]
): string {
  const current = parseClassesFromText(currentText);
  const knownSet = new Set(knownClasses.map((c) => c.toLowerCase()));
  const customClasses = current.filter((c) => !knownSet.has(c.toLowerCase()));
  const selectedKnown = new Set(
    current
      .filter((c) => knownSet.has(c.toLowerCase()))
      .map((c) => c.toLowerCase())
  );

  if (checked) {
    selectedKnown.add(toggledClass.toLowerCase());
  } else {
    selectedKnown.delete(toggledClass.toLowerCase());
  }

  const orderedKnown = knownClasses.filter((c) =>
    selectedKnown.has(c.toLowerCase())
  );
  return [...orderedKnown, ...customClasses].join(', ');
}

export interface SalaryCalculation {
  baseSalary: number;
  absentDays: number;
  leaveDays: number;
  suggestedDeduction: number;
  suggestedNet: number;
}

export function calcTeacherSalary(
  teacher: Teacher | undefined,
  teacherAttendance: TeacherAttendanceRecord[],
  month: string
): SalaryCalculation {
  if (!teacher) {
    return {
      baseSalary: 0,
      absentDays: 0,
      leaveDays: 0,
      suggestedDeduction: 0,
      suggestedNet: 0,
    };
  }

  const baseSalary = Math.max(0, Number(teacher.salary) || 0);
  const monthPrefix = month.slice(0, 7);
  const records = teacherAttendance.filter(
    (a) => a.teacherId === teacher.id && a.date.startsWith(monthPrefix)
  );
  const absentDays = records.filter((r) => r.status === 'Absent').length;
  const leaveDays = records.filter((r) => r.status === 'Leave').length;

  // Policy: 1 excused absence/leave allowed per month; additional unexcused absences deduct daily rate (base / 30)
  const chargeableAbsences = Math.max(0, absentDays - 1);
  const dailyRate = Math.round(baseSalary / 30);
  const suggestedDeduction = chargeableAbsences * dailyRate;
  const suggestedNet = Math.max(0, baseSalary - suggestedDeduction);

  return {
    baseSalary,
    absentDays,
    leaveDays,
    suggestedDeduction,
    suggestedNet,
  };
}

export function hasDuplicateSalary(
  salaries: SalaryRecord[],
  teacherId: string,
  month: string
): boolean {
  return salaries.some(
    (s) => s.teacherId === teacherId && s.month === month
  );
}

export interface PeriodicReportRow {
  recordId: string;
  date: string;
  type: PeriodicTestType;
  className: string;
  subject: string;
  roll: string;
  studentName: string;
  marks: number;
  totalMarks: number;
  percentage: number;
}

export function isDateInPeriod(
  recordDate: string,
  anchorDate: string,
  period: PeriodicTestType
): boolean {
  if (!recordDate || !anchorDate) return true;
  if (period === 'Daily') {
    return recordDate === anchorDate;
  }
  if (period === 'Monthly') {
    return recordDate.slice(0, 7) === anchorDate.slice(0, 7);
  }
  // Weekly: 7-day window ending on anchorDate (inclusive)
  const end = new Date(`${anchorDate}T00:00:00Z`).getTime();
  const rec = new Date(`${recordDate}T00:00:00Z`).getTime();
  if (Number.isNaN(end) || Number.isNaN(rec)) return false;
  const diffDays = (end - rec) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= 6;
}

export function filterPeriodicReports(
  periodicMarks: PeriodicMarkRecord[],
  students: Student[],
  filters: {
    period: PeriodicTestType;
    date: string;
    className: string;
    subject: string;
  }
): PeriodicReportRow[] {
  const studentByRoll = new Map<string, Student>();
  for (const s of students) {
    studentByRoll.set(normRoll(s.roll), s);
  }

  const rows: PeriodicReportRow[] = [];

  for (const rec of periodicMarks) {
    if (filters.className && rec.className !== filters.className) continue;
    if (
      filters.subject &&
      rec.subject.toLowerCase() !== filters.subject.toLowerCase()
    ) {
      continue;
    }

    // Period filtering: Daily shows Daily on that date; Weekly shows Daily/Weekly in 7-day window; Monthly shows all tests in that month
    if (filters.period === 'Daily' && rec.type !== 'Daily') continue;
    if (
      filters.period === 'Weekly' &&
      rec.type !== 'Daily' &&
      rec.type !== 'Weekly'
    ) {
      continue;
    }
    if (!isDateInPeriod(rec.date, filters.date, filters.period)) continue;

    for (const entry of rec.entries) {
      const student = studentByRoll.get(normRoll(entry.roll));
      const pct =
        rec.totalMarks > 0
          ? Math.round((entry.marks / rec.totalMarks) * 1000) / 10
          : 0;
      rows.push({
        recordId: rec.id,
        date: rec.date,
        type: rec.type,
        className: rec.className,
        subject: rec.subject,
        roll: entry.roll,
        studentName: student ? student.name : `Roll ${entry.roll}`,
        marks: entry.marks,
        totalMarks: rec.totalMarks,
        percentage: pct,
      });
    }
  }

  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.roll.localeCompare(b.roll));
}

export function gradeFromPercent(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 60) return 'C';
  if (pct >= 50) return 'D';
  if (pct >= 40) return 'E';
  return 'F';
}

export function computeReportCardSummary(results: ResultRecord[]) {
  const totalObtained = results.reduce((sum, r) => sum + r.obtained, 0);
  const totalMax = results.reduce((sum, r) => sum + r.total, 0);
  const percentage =
    totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  return {
    totalObtained,
    totalMax,
    percentage,
    grade: gradeFromPercent(percentage),
    status: percentage >= 40 ? 'Pass' : 'Fail',
  };
}

export function inSessionRange(
  dateStr: string,
  session?: SessionRecord | null
): boolean {
  if (!session) return true;
  if (!dateStr) return false;
  if (session.start && dateStr < session.start) return false;
  if (session.end && dateStr > session.end) return false;
  return true;
}

export function ensureDefaultSessions(sessions?: SessionRecord[]): SessionRecord[] {
  if (sessions && sessions.length > 0) return sessions;
  return [
    {
      id: 'sess-default',
      name: '2026-2027',
      start: '',
      end: '',
      active: true,
    },
  ];
}

export function sanitizeMediaUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (trimmed === '/favicon.ico') {
    return trimmed;
  }

  // Allow safe relative local asset paths
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('data:image/')) {
    if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      return trimmed;
    }
    if (trimmed.startsWith('/src/assets/')) {
      return trimmed;
    }
    return null;
  }

  if (/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function getSchoolLogoUrl(logoDataUrl?: string | null): string {
  return sanitizeMediaUrl(logoDataUrl) || '/favicon.ico';
}

export function safeParseStorageKey(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('"') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return typeof parsed === 'string' ? parsed : null;
    } catch {
      return trimmed.replace(/^"+|"+$/g, '');
    }
  }
  return trimmed;
}

export function generateNextCertificateNo(certificates: CertificateRecord[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 100;
  for (const c of certificates) {
    const m = c.certNo.match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `CERT-${year}-${maxSeq + 1}`;
}

export function generateNextReceiptNo(fees: { receiptNo: string }[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 400;
  for (const f of fees) {
    const m = f.receiptNo.match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `REC-${year}-${maxSeq + 1}`;
}

export function generateNextSlipNo(salaries: { slipNo: string }[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 200;
  for (const s of salaries) {
    const m = s.slipNo.match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `PAY-${year}-${maxSeq + 1}`;
}

export function authenticateStudentPortal(
  students: Student[],
  rollInput: string,
  passwordInput: string
): Student | null {
  const targetRoll = normRoll(rollInput);
  if (!targetRoll || !passwordInput) return null;
  const student = students.find((s) => normRoll(s.roll) === targetRoll);
  if (!student || !student.portalPassword) return null;
  if (passwordInput !== student.portalPassword) return null;
  return student;
}

export interface StudentPortalPeriodicRow {
  recordId: string;
  date: string;
  type: PeriodicTestType;
  className: string;
  subject: string;
  marks: number;
  totalMarks: number;
  percentage: number;
}

export interface StudentPortalSummary {
  student: Student | null;
  attendance: {
    records: SchoolData['studentAttendance'];
    total: number;
    present: number;
    absent: number;
    leave: number;
    rate: number;
  };
  periodicRows: StudentPortalPeriodicRow[];
  results: ResultRecord[];
  terms: string[];
  latestTerm: string;
  latestTermSummary: ReturnType<typeof computeReportCardSummary>;
  fees: SchoolData['fees'];
  totalFeesPaid: number;
  certificates: CertificateRecord[];
}

export function getStudentPortalSummary(
  school: SchoolData,
  studentRoll: string
): StudentPortalSummary {
  const target = normRoll(studentRoll);
  const student = school.students.find((s) => normRoll(s.roll) === target) || null;

  const attendanceRecords = [...school.studentAttendance]
    .filter((a) => normRoll(a.roll) === target)
    .sort((a, b) => b.date.localeCompare(a.date));
  const present = attendanceRecords.filter((a) => a.status === 'Present').length;
  const absent = attendanceRecords.filter((a) => a.status === 'Absent').length;
  const leave = attendanceRecords.filter((a) => a.status === 'Leave').length;
  const totalAtt = attendanceRecords.length;
  const rate = totalAtt > 0 ? Math.round((present / totalAtt) * 1000) / 10 : 0;

  const periodicRows: StudentPortalPeriodicRow[] = [];
  for (const pm of school.periodicMarks) {
    const entry = pm.entries.find((e) => normRoll(e.roll) === target);
    if (!entry) continue;
    const pct =
      pm.totalMarks > 0 ? Math.round((entry.marks / pm.totalMarks) * 1000) / 10 : 0;
    periodicRows.push({
      recordId: pm.id,
      date: pm.date,
      type: pm.type,
      className: pm.className,
      subject: pm.subject,
      marks: entry.marks,
      totalMarks: pm.totalMarks,
      percentage: pct,
    });
  }
  periodicRows.sort((a, b) => b.date.localeCompare(a.date));

  const studentResults = school.results.filter((r) => normRoll(r.roll) === target);
  const termSet = new Set<string>();
  for (const r of studentResults) {
    if (r.term) termSet.add(r.term);
  }
  const terms = Array.from(termSet);
  const latestTerm = terms[terms.length - 1] || '';
  const latestTermResults = latestTerm
    ? studentResults.filter((r) => r.term === latestTerm)
    : studentResults;
  const latestTermSummary = computeReportCardSummary(latestTermResults);

  const studentFees = [...school.fees]
    .filter((f) => normRoll(f.roll) === target)
    .sort((a, b) => b.date.localeCompare(a.date));
  const totalFeesPaid = studentFees.reduce((sum, f) => sum + f.amount, 0);

  const studentCertificates = [...school.certificates]
    .filter((c) => normRoll(c.roll) === target)
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate));

  return {
    student,
    attendance: {
      records: attendanceRecords,
      total: totalAtt,
      present,
      absent,
      leave,
      rate,
    },
    periodicRows,
    results: studentResults,
    terms,
    latestTerm,
    latestTermSummary,
    fees: studentFees,
    totalFeesPaid,
    certificates: studentCertificates,
  };
}

export function getShareablePortalUrl(origin: string, schoolId: string): string {
  const query = `/?school=${encodeURIComponent(schoolId)}`;
  const trimmed = (origin || '').trim();
  if (!trimmed) return query;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.startsWith('ais-dev-')) {
      parsed.hostname = `ais-pre-${parsed.hostname.slice('ais-dev-'.length)}`;
    }
    return `${parsed.origin}${query}`;
  } catch {
    return `${trimmed.replace(/\/+$/, '')}${query}`;
  }
}

export function normalizeEmail(raw?: string | null): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function buildStudentPortalRecord(
  school: SchoolData,
  student: Student
): StudentPortalSyncRecord | null {
  const email = normalizeEmail(student.portalEmail);
  if (!email || !email.includes('@') || email.length < 3 || email.length > 160) {
    return null;
  }
  const target = normRoll(student.roll);
  if (!target) return null;

  const studentAttendance = school.studentAttendance
    .filter((a) => normRoll(a.roll) === target)
    .slice(-500);

  const periodicMarks: PeriodicMarkRecord[] = [];
  for (const pm of school.periodicMarks) {
    const ownEntries = pm.entries.filter((e) => normRoll(e.roll) === target);
    if (ownEntries.length > 0) {
      periodicMarks.push({
        ...pm,
        entries: ownEntries,
      });
    }
  }

  const results = school.results
    .filter((r) => normRoll(r.roll) === target)
    .slice(-200);

  const fees = school.fees
    .filter((f) => normRoll(f.roll) === target)
    .slice(-200);

  const certificates = school.certificates
    .filter((c) => normRoll(c.roll) === target)
    .slice(-50);

  const { portalPassword: _omitted, ...safeStudent } = student;

  return {
    id: `${school.id}__${target}`,
    schoolId: school.id,
    portalEmail: email,
    instituteProfile: {
      name: school.profile.name,
      tagline: school.profile.tagline,
      address: school.profile.address,
      phone: school.profile.phone,
      email: school.profile.email,
      principalName: school.profile.principalName,
      logoDataUrl: sanitizeMediaUrl(school.profile.logoDataUrl) ?? undefined,
    },
    currency: getSchoolCurrency(school.currency),
    sessions: ensureDefaultSessions(school.sessions).slice(0, 20),
    student: {
      ...safeStudent,
      portalEmail: email,
    },
    studentAttendance,
    periodicMarks: periodicMarks.slice(-200),
    results,
    fees,
    certificates,
  };
}

export function buildSchoolViewFromStudentPortal(
  portal: StudentPortalSyncRecord
): SchoolData {
  return {
    id: portal.schoolId,
    currency: getSchoolCurrency(portal.currency),
    profile: {
      name: portal.instituteProfile.name,
      tagline: portal.instituteProfile.tagline,
      address: portal.instituteProfile.address,
      phone: portal.instituteProfile.phone,
      email: portal.instituteProfile.email,
      principalName: portal.instituteProfile.principalName,
      logoDataUrl: sanitizeMediaUrl(portal.instituteProfile.logoDataUrl) ?? undefined,
    },
    principal: {
      username: 'locked',
      password: `locked-${portal.id}`,
      email: portal.instituteProfile.email,
      recoveryCode: 'LOCKED',
    },
    classes: [portal.student.className || 'Class 1'],
    sessions: ensureDefaultSessions(portal.sessions),
    students: [portal.student],
    teachers: [],
    studentAttendance: portal.studentAttendance,
    teacherAttendance: [],
    periodicMarks: portal.periodicMarks,
    results: portal.results,
    fees: portal.fees,
    salaries: [],
    certificates: portal.certificates,
  };
}

export function buildInstituteFromPreset(params: {
  id: string;
  name: string;
  principalName: string;
  email: string;
  phone: string;
  address: string;
  username: string;
  password: string;
  recoveryCode: string;
  presetKey: InstituteType;
  currency?: string;
}): SchoolData {
  const preset = INSTITUTE_PRESETS[params.presetKey] || INSTITUTE_PRESETS.k10;
  return {
    id: params.id,
    instituteType: preset.key,
    currency: getSchoolCurrency(params.currency),
    profile: {
      name: params.name.trim(),
      tagline: preset.defaultTagline,
      address: params.address.trim(),
      phone: params.phone.trim(),
      email: params.email.trim(),
      principalName: params.principalName.trim() || params.username.trim(),
    },
    principal: {
      username: params.username.trim(),
      password: params.password, // Preserved verbatim without .trim()
      email: params.email.trim(),
      recoveryCode: params.recoveryCode.trim() || 'RECOVER-2026',
    },
    classes: [...preset.classes],
    sections: [...preset.sections],
    subjects: [...preset.subjects],
    terms: [...preset.terms],
    defaultMonthlyFee: preset.defaultMonthlyFee,
    sessions: ensureDefaultSessions(),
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
}

export function applyInstitutePreset(
  school: SchoolData,
  presetKey: InstituteType
): SchoolData {
  const preset = INSTITUTE_PRESETS[presetKey] || INSTITUTE_PRESETS.k10;
  const seen = new Set(preset.classes.map((c) => c.trim().toLowerCase()));
  const preservedClasses = [...preset.classes];

  // Keep any class currently referenced by enrolled students so no student is orphaned
  for (const s of school.students) {
    const cls = s.className.trim();
    if (cls && !seen.has(cls.toLowerCase())) {
      seen.add(cls.toLowerCase());
      preservedClasses.push(cls);
    }
  }

  return {
    ...school,
    instituteType: preset.key,
    classes: preservedClasses,
    sections: [...preset.sections],
    subjects: [...preset.subjects],
    terms: [...preset.terms],
    defaultMonthlyFee: preset.defaultMonthlyFee,
  };
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export const SAMPLE_STUDENTS_CSV = [
  'roll,name,fatherName,className,section,monthlyFee,phone,portalPassword,portalEmail',
  '2001,Aisha Siddiqui,Tariq Siddiqui,Class 1,A,5000,0300-1112233,stu2001,aisha@gmail.com',
  '2002,Umar Farooq,Khalid Farooq,Class 2,A,5000,0321-4445566,stu2002,umar@gmail.com',
].join('\n');

export interface StudentsCsvParseResult {
  students: Student[];
  errors: string[];
  skippedDuplicates: number;
}

export function parseStudentsCsv(
  csvText: string,
  defaults: {
    className: string;
    section: string;
    monthlyFee: number;
    existingStudents: Student[];
  }
): StudentsCsvParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      students: [],
      errors: ['CSV input is empty.'],
      skippedDuplicates: 0,
    };
  }

  const existingRolls = new Set(defaults.existingStudents.map((s) => normRoll(s.roll)));
  const batchRolls = new Set<string>();
  const students: Student[] = [];
  const errors: string[] = [];
  let skippedDuplicates = 0;

  let startIdx = 0;
  let colMap: Record<string, number> = {
    roll: 0,
    name: 1,
    fatherName: 2,
    className: 3,
    section: 4,
    monthlyFee: 5,
    phone: 6,
    portalPassword: 7,
    portalEmail: 8,
  };

  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const looksLikeHeader =
    firstCols.some((c) => c === 'roll' || c === 'roll no' || c === 'rollno') &&
    firstCols.some((c) => c === 'name' || c === 'student name' || c === 'student');

  if (looksLikeHeader) {
    startIdx = 1;
    colMap = {};
    firstCols.forEach((col, idx) => {
      if (col === 'roll' || col === 'roll no' || col === 'rollno') colMap.roll = idx;
      else if (col === 'name' || col === 'student name' || col === 'student') colMap.name = idx;
      else if (col === 'father' || col === 'fathername' || col === 'father name' || col === 'guardian') colMap.fatherName = idx;
      else if (col === 'class' || col === 'classname' || col === 'grade') colMap.className = idx;
      else if (col === 'section' || col === 'sec') colMap.section = idx;
      else if (col === 'fee' || col === 'monthlyfee' || col === 'tuition') colMap.monthlyFee = idx;
      else if (col === 'phone' || col === 'mobile' || col === 'contact') colMap.phone = idx;
      else if (col === 'portalpassword' || col === 'password') colMap.portalPassword = idx;
      else if (col === 'portalemail' || col === 'portal email' || col === 'email' || col === 'student email') colMap.portalEmail = idx;
      else if (col === 'cnic' || col === 'bform' || col === 'b-form') colMap.cnic = idx;
      else if (col === 'gender') colMap.gender = idx;
    });
  }

  const today = new Date().toISOString().slice(0, 10);

  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const getCol = (key: string) => {
      const idx = colMap[key];
      return idx !== undefined && idx >= 0 && idx < cols.length ? cols[idx] : '';
    };

    const roll = getCol('roll').trim();
    const name = getCol('name').trim();

    if (!roll || !name) {
      errors.push(`Line ${i + 1}: roll number and student name are required.`);
      continue;
    }

    const rNorm = normRoll(roll);
    if (existingRolls.has(rNorm) || batchRolls.has(rNorm)) {
      skippedDuplicates++;
      errors.push(`Line ${i + 1}: Roll "${roll}" already exists (skipped).`);
      continue;
    }

    const rawFee = getCol('monthlyFee');
    let monthlyFee = defaults.monthlyFee;
    if (rawFee !== '') {
      const n = Number(rawFee);
      if (!Number.isFinite(n) || n < 0) {
        errors.push(`Line ${i + 1} (Roll ${roll}): invalid fee "${rawFee}".`);
        continue;
      }
      monthlyFee = n;
    }

    const rawGender = getCol('gender').toLowerCase();
    const gender: Student['gender'] =
      rawGender === 'female' ? 'Female' : rawGender === 'other' ? 'Other' : 'Male';

    const portalEmail = normalizeEmail(getCol('portalEmail'));

    batchRolls.add(rNorm);
    students.push({
      roll,
      name,
      fatherName: getCol('fatherName'),
      className: getCol('className') || defaults.className || 'Class 1',
      section: getCol('section') || defaults.section || 'A',
      gender,
      dob: '',
      phone: getCol('phone'),
      address: '',
      cnic: getCol('cnic'),
      monthlyFee,
      admissionDate: today,
      status: 'Active',
      portalPassword: getCol('portalPassword') || undefined,
      portalEmail: portalEmail && portalEmail.includes('@') ? portalEmail : undefined,
    });
  }

  return { students, errors, skippedDuplicates };
}

export function toFirestoreDocId(rawId: string): string {
  const trimmed = String(rawId ?? '').trim();
  if (!trimmed) return 'doc';
  const encoded = Array.from(trimmed)
    .map((ch) => (/[a-zA-Z0-9_-]/.test(ch) ? ch : `_${ch.charCodeAt(0).toString(16)}_`))
    .join('');
  return encoded.slice(0, 128) || 'doc';
}

export function prepareSchoolForCloudUpload(
  school: SchoolData,
  cloudUid: string,
  cloudEmail: string,
  options?: { forceRebindOwnership?: boolean }
): SchoolData {
  const cleanUid = cloudUid.trim();
  const cleanEmail = normalizeEmail(cloudEmail);
  const rebindOwnership =
    !school.ownerUid ||
    (Boolean(options?.forceRebindOwnership) && school.ownerUid !== cleanUid);

  const uidSuffix = cleanUid.slice(0, 8);
  const baseId = toFirestoreDocId(school.id);
  const resolvedId =
    rebindOwnership && uidSuffix && !baseId.endsWith(`-${uidSuffix}`)
      ? toFirestoreDocId(`${baseId.slice(0, 118)}-${uidSuffix}`)
      : baseId;

  const ownerUid = rebindOwnership ? cleanUid : school.ownerUid!;
  const ownerEmail = rebindOwnership
    ? cleanEmail
    : normalizeEmail(school.ownerEmail) || cleanEmail;

  const seen = new Set<string>();
  const allowedEmails: string[] = [];
  if (ownerEmail) {
    seen.add(ownerEmail);
    allowedEmails.push(ownerEmail);
  }
  if (!rebindOwnership || options?.forceRebindOwnership) {
    for (const raw of school.allowedEmails || []) {
      const em = normalizeEmail(raw);
      if (em && em.length >= 3 && em.length <= 160 && !seen.has(em)) {
        seen.add(em);
        allowedEmails.push(em);
        if (allowedEmails.length >= 30) break;
      }
    }
  }

  return {
    ...school,
    id: resolvedId,
    ownerUid,
    ownerEmail,
    allowedEmails,
  };
}

export function getLatestDateOrToday(dates: (string | undefined | null)[]): string {
  let latest = '';
  for (const d of dates) {
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d > latest) {
      latest = d;
    }
  }
  return latest || new Date().toISOString().slice(0, 10);
}

export function getLatestMonthOrCurrent(months: (string | undefined | null)[]): string {
  let latest = '';
  for (const m of months) {
    if (m && /^\d{4}-\d{2}$/.test(m) && m > latest) {
      latest = m;
    }
  }
  return latest || new Date().toISOString().slice(0, 7);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea fallback
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}
