import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyInstitutePreset,
  authenticateStudentPortal,
  buildInstituteFromPreset,
  buildSchoolViewFromStudentPortal,
  buildStudentPortalRecord,
  calcTeacherSalary,
  computeReportCardSummary,
  ensureDefaultSessions,
  filterPeriodicReports,
  formatMoney,
  generateNextCertificateNo,
  generateNextReceiptNo,
  generateNextSlipNo,
  getLatestDateOrToday,
  getLatestMonthOrCurrent,
  getSchoolCurrency,
  getSchoolLogoUrl,
  getShareablePortalUrl,
  getStudentPortalSummary,
  hasDuplicateSalary,
  inSessionRange,
  INSTITUTE_PRESETS,
  isRollUnique,
  migrateStudentRoll,
  normRoll,
  parseClassesFromText,
  parseMarksCsv,
  parseStudentsCsv,
  prepareSchoolForCloudUpload,
  removeSchoolClass,
  renameSchoolClass,
  reorderSchoolClass,
  safeParseStorageKey,
  sanitizeMediaUrl,
  suggestNextRoll,
  syncClassesFromCheckboxes,
  toFirestoreDocId,
  validateMarkEntry,
} from './erpLogic';
import type { SchoolData, Student, Teacher } from '../types/erp';

function makeStudent(roll: string, className = 'Class 5', name = 'Ali'): Student {
  return {
    roll,
    name,
    fatherName: 'Ahmed',
    className,
    section: 'A',
    gender: 'Male',
    dob: '2014-03-10',
    phone: '0300-1234567',
    address: 'Lahore',
    cnic: '35202-1234567-1',
    monthlyFee: 4500,
    admissionDate: '2025-04-01',
    status: 'Active',
  };
}

test('global roll suggestion and uniqueness across classes', () => {
  const students = [makeStudent('1001', 'Class 1'), makeStudent('1005', 'Class 5')];
  assert.equal(suggestNextRoll(students), '1006');
  assert.equal(isRollUnique(students, '1005'), false);
  assert.equal(isRollUnique(students, ' 1005 ', '1005'), true);
  assert.equal(isRollUnique(students, '1001', '1005'), false);
  assert.equal(normRoll(' r-101 '), 'R-101');
});

test('migrateStudentRoll cascades updates across all linked modules', () => {
  const school: SchoolData = {
    id: 's1',
    profile: { name: 'Test', tagline: '', address: '', phone: '', email: '', principalName: 'P' },
    principal: { username: 'p', password: 'pw', email: 'p@test.com', recoveryCode: '1234' },
    classes: ['Class 1'],
    sessions: ensureDefaultSessions(),
    students: [makeStudent('1001')],
    teachers: [],
    studentAttendance: [{ id: 'a1', date: '2026-11-20', className: 'Class 1', roll: '1001', status: 'Present' }],
    teacherAttendance: [],
    periodicMarks: [
      {
        id: 'pm1',
        date: '2026-11-20',
        type: 'Daily',
        className: 'Class 1',
        subject: 'Math',
        totalMarks: 25,
        entries: [{ roll: '1001', marks: 22 }],
      },
    ],
    results: [{ id: 'r1', roll: '1001', term: 'Mid Term', subject: 'Math', obtained: 85, total: 100, date: '2026-11-01' }],
    fees: [{ id: 'f1', receiptNo: 'REC-1', roll: '1001', month: '2026-11', amount: 4500, status: 'Paid', date: '2026-11-05', remarks: '' }],
    salaries: [],
    certificates: [
      {
        id: 'c1',
        certNo: 'CERT-2026-101',
        roll: '1001',
        studentName: 'Ali',
        fatherName: 'Ahmed',
        className: 'Class 1',
        type: 'Bonafide Certificate',
        issueDate: '2026-11-10',
        remarks: '',
        bodyText: 'Certified.',
      },
    ],
  };

  const migrated = migrateStudentRoll(school, '1001', '2001');
  assert.equal(migrated.fees[0].roll, '2001');
  assert.equal(migrated.results[0].roll, '2001');
  assert.equal(migrated.certificates[0].roll, '2001');
  assert.equal(migrated.studentAttendance[0].roll, '2001');
  assert.equal(migrated.periodicMarks[0].entries[0].roll, '2001');
});

test('parseMarksCsv supports both 2-col and 4-col with header detection and validation', () => {
  const csv4 = `roll,subject,marks,total\n1001,Physics,42,50\n1002,Physics,60,50\n1003,Physics,-5,50`;
  const res4 = parseMarksCsv(csv4, 100);
  assert.equal(res4.detectedSubject, 'Physics');
  assert.equal(res4.detectedTotal, 50);
  assert.equal(res4.rows.length, 1);
  assert.equal(res4.rows[0].roll, '1001');
  assert.equal(res4.rows[0].marks, 42);
  assert.equal(res4.errors.length, 2);

  const csv2 = `1001,18\n1002,20`;
  const res2 = parseMarksCsv(csv2, 25);
  assert.equal(res2.rows.length, 2);
  assert.equal(res2.errors.length, 0);

  assert.equal(validateMarkEntry('26', 25).valid, false);
  assert.equal(validateMarkEntry('-1', 25).valid, false);
  assert.equal(validateMarkEntry('24', 25).valid, true);
});

test('bidirectional class checkbox and text input sync preserves custom classes', () => {
  const known = ['Class 1', 'Class 2', 'Class 3'];
  const afterCheck = syncClassesFromCheckboxes('Class 1, Montessori', 'Class 3', true, known);
  assert.deepEqual(parseClassesFromText(afterCheck), ['Class 1', 'Class 3', 'Montessori']);

  const afterUncheck = syncClassesFromCheckboxes(afterCheck, 'Class 1', false, known);
  assert.deepEqual(parseClassesFromText(afterUncheck), ['Class 3', 'Montessori']);
});

test('teacher salary recalculates per teacher/month and detects duplicates', () => {
  const teacher: Teacher = {
    id: 't1',
    name: 'Sara',
    subject: 'English',
    classes: ['Class 5'],
    salary: 60000,
    phone: '0300',
    cnic: '',
    joiningDate: '2024-01-01',
    username: 'sara',
    password: 'pw',
  };
  const att = [
    { id: '1', date: '2026-11-02', teacherId: 't1', status: 'Absent' as const },
    { id: '2', date: '2026-11-03', teacherId: 't1', status: 'Absent' as const },
  ];
  const calc = calcTeacherSalary(teacher, att, '2026-11');
  assert.equal(calc.absentDays, 2);
  assert.equal(calc.suggestedDeduction, 2000);
  assert.equal(calc.suggestedNet, 58000);

  const paid = [
    {
      id: 'sal1',
      slipNo: 'SAL-1',
      teacherId: 't1',
      teacherName: 'Sara',
      month: '2026-11',
      baseSalary: 60000,
      deductions: 2000,
      bonus: 0,
      netPaid: 58000,
      date: '2026-11-24',
      remarks: '',
    },
  ];
  assert.equal(hasDuplicateSalary(paid, 't1', '2026-11'), true);
  assert.equal(hasDuplicateSalary(paid, 't1', '2026-12'), false);
});

test('filterPeriodicReports iterates record.entries accurately for Daily, Weekly, and Monthly', () => {
  const students = [makeStudent('1001', 'Class 5', 'Zainab')];
  const records = [
    {
      id: 'pm1',
      date: '2026-11-20',
      type: 'Daily' as const,
      className: 'Class 5',
      subject: 'Math',
      totalMarks: 20,
      entries: [{ roll: '1001', marks: 18 }],
    },
    {
      id: 'pm2',
      date: '2026-11-22',
      type: 'Weekly' as const,
      className: 'Class 5',
      subject: 'Math',
      totalMarks: 50,
      entries: [{ roll: '1001', marks: 45 }],
    },
  ];

  const weekly = filterPeriodicReports(records, students, {
    period: 'Weekly',
    date: '2026-11-24',
    className: 'Class 5',
    subject: 'Math',
  });
  assert.equal(weekly.length, 2);
  assert.equal(weekly[0].studentName, 'Zainab');
  assert.equal(weekly[1].marks, 45);
});

test('security, session range, report card summary, and storage key parsing', () => {
  assert.equal(sanitizeMediaUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeMediaUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeMediaUrl('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(sanitizeMediaUrl('/favicon.ico'), '/favicon.ico');
  assert.equal(getSchoolLogoUrl(undefined), '/favicon.ico');
  assert.equal(getSchoolLogoUrl('javascript:alert(1)'), '/favicon.ico');
  assert.equal(getSchoolLogoUrl('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(safeParseStorageKey('"school-1"'), 'school-1');
  assert.equal(safeParseStorageKey('school-1'), 'school-1');

  const sess = ensureDefaultSessions()[0];
  assert.equal(inSessionRange('2026-11-24', sess), true);

  const summary = computeReportCardSummary([
    { id: '1', roll: '1001', term: 'Final', subject: 'Math', obtained: 90, total: 100, date: '2026-11-01' },
    { id: '2', roll: '1001', term: 'Final', subject: 'Science', obtained: 80, total: 100, date: '2026-11-01' },
  ]);
  assert.equal(summary.percentage, 85);
  assert.equal(summary.grade, 'A');

  assert.match(generateNextCertificateNo([]), /^CERT-\d{4}-101$/);

  const year = new Date().getFullYear();
  assert.equal(generateNextReceiptNo([]), `REC-${year}-401`);
  assert.equal(
    generateNextReceiptNo([
      { receiptNo: `REC-${year}-401` },
      { receiptNo: `REC-${year}-403` },
    ]),
    `REC-${year}-404`
  );

  assert.equal(generateNextSlipNo([]), `PAY-${year}-201`);
  assert.equal(
    generateNextSlipNo([{ slipNo: `PAY-${year}-205` }]),
    `PAY-${year}-206`
  );
});

test('renameSchoolClass cascades across students, teachers, attendance, periodicMarks, and certificates', () => {
  const school: SchoolData = {
    id: 's1',
    profile: { name: 'Test', tagline: '', address: '', phone: '', email: '', principalName: 'P' },
    principal: { username: 'p', password: 'pw', email: 'p@test.com', recoveryCode: '1234' },
    classes: ['Class 1', 'Class 2'],
    sessions: ensureDefaultSessions(),
    students: [makeStudent('1001', 'Class 1')],
    teachers: [
      {
        id: 't1',
        name: 'Nadia',
        subject: 'Math',
        classes: ['Class 1', 'Class 2'],
        salary: 50000,
        phone: '',
        cnic: '',
        joiningDate: '2024-01-01',
        username: 'nadia',
        password: 'pw',
      },
    ],
    studentAttendance: [{ id: 'a1', date: '2026-11-20', className: 'Class 1', roll: '1001', status: 'Present' }],
    teacherAttendance: [],
    periodicMarks: [
      {
        id: 'pm1',
        date: '2026-11-20',
        type: 'Daily',
        className: 'Class 1',
        subject: 'Math',
        totalMarks: 25,
        entries: [{ roll: '1001', marks: 20 }],
      },
    ],
    results: [],
    fees: [],
    salaries: [],
    certificates: [
      {
        id: 'c1',
        certNo: 'CERT-2026-101',
        roll: '1001',
        studentName: 'Ali',
        fatherName: 'Ahmed',
        className: 'Class 1',
        type: 'Bonafide Certificate',
        issueDate: '2026-11-10',
        remarks: '',
        bodyText: 'Certified.',
      },
    ],
  };

  const dup = renameSchoolClass(school, 'Class 1', 'class 2');
  assert.equal(dup.ok, false);

  const renamed = renameSchoolClass(school, 'Class 1', 'Grade 1');
  assert.equal(renamed.ok, true);
  assert.deepEqual(renamed.school.classes, ['Grade 1', 'Class 2']);
  assert.equal(renamed.school.students[0].className, 'Grade 1');
  assert.deepEqual(renamed.school.teachers[0].classes, ['Grade 1', 'Class 2']);
  assert.equal(renamed.school.studentAttendance[0].className, 'Grade 1');
  assert.equal(renamed.school.periodicMarks[0].className, 'Grade 1');
  assert.equal(renamed.school.certificates[0].className, 'Grade 1');

  const blockedRemove = removeSchoolClass(renamed.school, 'Grade 1');
  assert.equal(blockedRemove.ok, false);

  const allowedRemove = removeSchoolClass(renamed.school, 'Class 2');
  assert.equal(allowedRemove.ok, true);
  assert.deepEqual(allowedRemove.school.classes, ['Grade 1']);
  assert.deepEqual(allowedRemove.school.teachers[0].classes, ['Grade 1']);

  assert.deepEqual(reorderSchoolClass(['A', 'B', 'C'], 1, 'up'), ['B', 'A', 'C']);
  assert.deepEqual(reorderSchoolClass(['A', 'B', 'C'], 0, 'down'), ['B', 'A', 'C']);
});

test('authenticateStudentPortal & getStudentPortalSummary strictly scope student access', () => {
  const s1: Student = { ...makeStudent('r-101', 'Class 9', 'Amina'), portalPassword: 'stu 123' };
  const s2: Student = { ...makeStudent('1002', 'Class 9', 'Bilal') }; // No portalPassword set
  const s3: Student = { ...makeStudent('1006', 'Class 10', 'Saad'), status: 'Graduated', portalPassword: 'grad99' };

  assert.equal(authenticateStudentPortal([s1, s2, s3], ' r-101 ', 'stu 123')?.name, 'Amina');
  assert.equal(authenticateStudentPortal([s1, s2, s3], 'R-101', 'stu 123 ') , null); // Verbatim password
  assert.equal(authenticateStudentPortal([s1, s2, s3], '1002', ''), null);
  assert.equal(authenticateStudentPortal([s1, s2, s3], '1002', 'anything'), null);
  assert.equal(authenticateStudentPortal([s1, s2, s3], '1006', 'grad99')?.name, 'Saad');

  const school: SchoolData = {
    id: 's1',
    profile: { name: 'Test', tagline: '', address: '', phone: '', email: '', principalName: 'P' },
    principal: { username: 'p', password: 'pw', email: 'p@test.com', recoveryCode: '1234' },
    classes: ['Class 9', 'Class 10'],
    sessions: ensureDefaultSessions(),
    students: [s1, s2],
    teachers: [],
    studentAttendance: [
      { id: 'a1', date: '2026-11-24', className: 'Class 9', roll: 'R-101', status: 'Present' },
      { id: 'a2', date: '2026-11-23', className: 'Class 9', roll: 'r-101', status: 'Absent' },
      { id: 'a3', date: '2026-11-24', className: 'Class 9', roll: '1002', status: 'Present' },
    ],
    teacherAttendance: [],
    periodicMarks: [
      {
        id: 'pm1',
        date: '2026-11-20',
        type: 'Daily',
        className: 'Class 9',
        subject: 'Math',
        totalMarks: 25,
        entries: [
          { roll: 'R-101', marks: 22 },
          { roll: '1002', marks: 18 },
        ],
      },
    ],
    results: [
      { id: 'r1', roll: 'R-101', term: 'Mid Term', subject: 'Math', obtained: 90, total: 100, date: '2026-10-15' },
      { id: 'r2', roll: '1002', term: 'Mid Term', subject: 'Math', obtained: 65, total: 100, date: '2026-10-15' },
    ],
    fees: [
      { id: 'f1', receiptNo: 'REC-1', roll: 'R-101', month: '2026-11', amount: 4500, status: 'Paid', date: '2026-11-05', remarks: '' },
      { id: 'f2', receiptNo: 'REC-2', roll: '1002', month: '2026-11', amount: 4500, status: 'Paid', date: '2026-11-05', remarks: '' },
    ],
    salaries: [],
    certificates: [
      {
        id: 'c1',
        certNo: 'CERT-1',
        roll: '1002',
        studentName: 'Bilal',
        fatherName: 'Ahmed',
        className: 'Class 9',
        type: 'Bonafide Certificate',
        issueDate: '2026-11-10',
        remarks: '',
        bodyText: 'Certified.',
      },
    ],
  };

  const summary = getStudentPortalSummary(school, 'R-101');
  assert.equal(summary.student?.name, 'Amina');
  assert.equal(summary.attendance.total, 2);
  assert.equal(summary.attendance.present, 1);
  assert.equal(summary.attendance.rate, 50);
  assert.equal(summary.periodicRows.length, 1);
  assert.equal(summary.periodicRows[0].marks, 22);
  assert.equal(summary.results.length, 1);
  assert.equal(summary.latestTermSummary.percentage, 90);
  assert.equal(summary.fees.length, 1);
  assert.equal(summary.totalFeesPaid, 4500);
  assert.equal(summary.certificates.length, 0);
});

test('institute presets, currency formatting, and safe preset application preserve enrolled student classes', () => {
  assert.equal(getSchoolCurrency(undefined), 'PKR');
  assert.equal(getSchoolCurrency(' usd '), 'USD');
  assert.equal(formatMoney(12500, 'USD'), 'USD 12,500');
  assert.equal(formatMoney(5000, undefined), 'PKR 5,000');

  const academy = buildInstituteFromPreset({
    id: 'apex-academy',
    name: 'Apex Coaching',
    principalName: 'Dr. Kamran',
    email: 'info@apex.edu',
    phone: '0300-123',
    address: 'Lahore',
    username: 'kamran',
    password: 'pw 123',
    recoveryCode: 'APEX-1',
    presetKey: 'academy',
    currency: 'usd',
  });

  assert.equal(academy.instituteType, 'academy');
  assert.equal(academy.currency, 'USD');
  assert.equal(academy.principal.password, 'pw 123');
  assert.deepEqual(academy.classes, INSTITUTE_PRESETS.academy.classes);
  assert.equal(academy.defaultMonthlyFee, INSTITUTE_PRESETS.academy.defaultMonthlyFee);

  const withStudent: SchoolData = {
    ...academy,
    students: [makeStudent('201', 'Custom Honors Batch', 'Sara')],
  };
  const switched = applyInstitutePreset(withStudent, 'college');
  assert.equal(switched.instituteType, 'college');
  assert.ok(switched.classes.includes('1st Year'));
  assert.ok(switched.classes.includes('Custom Honors Batch'));
});

test('parseStudentsCsv parses headers, quoted names, portalEmail, defaults, and rejects duplicates/bad fees', () => {
  const existing = [makeStudent('1001', 'Class 1', 'Existing')];
  const csv = [
    'roll,name,fatherName,className,section,monthlyFee,phone,portalPassword,portalEmail',
    '1001,Duplicate Kid,Father A,Class 1,A,5000,0300,pw1,dup@gmail.com',
    '2001,"Zara, Khan",Tariq Khan,Batch A,Morning,6000,0311-999,zara 123, Zara.Khan@Gmail.com ',
    '2002,Hamza Ali,Imran Ali,,,,,,',
    '2002,Batch Dup,Father B,Class 1,A,5000,,,',
    '2003,Bad Fee,Father C,Class 1,A,-100,,,',
  ].join('\n');

  const parsed = parseStudentsCsv(csv, {
    className: 'Batch A',
    section: 'A',
    monthlyFee: 4500,
    existingStudents: existing,
  });

  assert.equal(parsed.students.length, 2);
  assert.equal(parsed.skippedDuplicates, 2);
  assert.equal(parsed.errors.length, 3);
  assert.equal(parsed.students[0].name, 'Zara, Khan');
  assert.equal(parsed.students[0].monthlyFee, 6000);
  assert.equal(parsed.students[0].portalPassword, 'zara 123');
  assert.equal(parsed.students[0].portalEmail, 'zara.khan@gmail.com');
  assert.equal(parsed.students[1].className, 'Batch A');
  assert.equal(parsed.students[1].monthlyFee, 4500);
  assert.equal(parsed.students[1].portalEmail, undefined);
});

test('buildStudentPortalRecord and buildSchoolViewFromStudentPortal isolate one student without leaking peers or credentials', () => {
  const s1: Student = {
    ...makeStudent('1001', 'Class 9', 'Amina'),
    portalPassword: 'secret-password',
    portalEmail: ' Amina.Parent@Gmail.com ',
  };
  const s2: Student = { ...makeStudent('1002', 'Class 9', 'Bilal') };

  const school: SchoolData = {
    id: 'al-noor',
    currency: 'USD',
    profile: {
      name: 'Al-Noor Academy',
      tagline: 'Excellence',
      address: 'Lahore',
      phone: '042-111',
      email: 'info@alnoor.edu',
      principalName: 'Dr. Tariq',
    },
    principal: {
      username: 'principal',
      password: 'super-secret-principal-pw',
      email: 'p@alnoor.edu',
      recoveryCode: 'SECRET-CODE',
    },
    classes: ['Class 9'],
    sessions: ensureDefaultSessions(),
    students: [s1, s2],
    teachers: [
      {
        id: 't1',
        name: 'Nadia',
        subject: 'Math',
        classes: ['Class 9'],
        salary: 70000,
        phone: '0300',
        cnic: '123',
        joiningDate: '2024-01-01',
        username: 'nadia',
        password: 'teacher-password',
      },
    ],
    studentAttendance: [
      { id: 'a1', date: '2026-11-24', className: 'Class 9', roll: '1001', status: 'Present' },
      { id: 'a2', date: '2026-11-24', className: 'Class 9', roll: '1002', status: 'Absent' },
    ],
    teacherAttendance: [],
    periodicMarks: [
      {
        id: 'pm1',
        date: '2026-11-20',
        type: 'Weekly',
        className: 'Class 9',
        subject: 'Math',
        totalMarks: 50,
        entries: [
          { roll: '1001', marks: 46 },
          { roll: '1002', marks: 29 },
        ],
      },
    ],
    results: [
      { id: 'r1', roll: '1001', term: 'Mid Term', subject: 'Math', obtained: 92, total: 100, date: '2026-10-10' },
      { id: 'r2', roll: '1002', term: 'Mid Term', subject: 'Math', obtained: 55, total: 100, date: '2026-10-10' },
    ],
    fees: [
      { id: 'f1', receiptNo: 'REC-1', roll: '1001', month: '2026-11', amount: 4500, status: 'Paid', date: '2026-11-05', remarks: '' },
      { id: 'f2', receiptNo: 'REC-2', roll: '1002', month: '2026-11', amount: 4500, status: 'Paid', date: '2026-11-05', remarks: '' },
    ],
    salaries: [],
    certificates: [],
  };

  assert.equal(buildStudentPortalRecord(school, s2), null);

  const portal = buildStudentPortalRecord(school, s1);
  assert.ok(portal);
  assert.equal(portal.portalEmail, 'amina.parent@gmail.com');
  assert.equal(portal.student.portalPassword, undefined);
  assert.equal(portal.studentAttendance.length, 1);
  assert.equal(portal.studentAttendance[0].roll, '1001');
  assert.equal(portal.periodicMarks.length, 1);
  assert.equal(portal.periodicMarks[0].entries.length, 1);
  assert.equal(portal.periodicMarks[0].entries[0].roll, '1001');
  assert.equal(portal.results.length, 1);
  assert.equal(portal.fees.length, 1);

  const viewSchool = buildSchoolViewFromStudentPortal(portal);
  assert.equal(viewSchool.students.length, 1);
  assert.equal(viewSchool.teachers.length, 0);
  assert.notEqual(viewSchool.principal.password, school.principal.password);
  const summary = getStudentPortalSummary(viewSchool, '1001');
  assert.equal(summary.student?.name, 'Amina');
  assert.equal(summary.latestTermSummary.percentage, 92);
  assert.equal(summary.totalFeesPaid, 4500);
});

test('getShareablePortalUrl rewrites ais-dev preview URLs to public ais-pre shared URLs', () => {
  assert.equal(
    getShareablePortalUrl(
      'https://ais-dev-tivkni5hj5uikstwfqmsdw-684625450777.asia-east1.run.app',
      'al noor'
    ),
    'https://ais-pre-tivkni5hj5uikstwfqmsdw-684625450777.asia-east1.run.app/?school=al%20noor'
  );
  assert.equal(
    getShareablePortalUrl(
      'https://ais-pre-tivkni5hj5uikstwfqmsdw-684625450777.asia-east1.run.app',
      'al-noor'
    ),
    'https://ais-pre-tivkni5hj5uikstwfqmsdw-684625450777.asia-east1.run.app/?school=al-noor'
  );
  assert.equal(
    getShareablePortalUrl('http://localhost:3000', 'beaconhouse'),
    'http://localhost:3000/?school=beaconhouse'
  );
  assert.equal(getShareablePortalUrl('', 'beaconhouse'), '/?school=beaconhouse');
});

test('prepareSchoolForCloudUpload handles ID collision disambiguation, ownership rebinding, and email caps', () => {
  assert.equal(toFirestoreDocId('al-noor/campus 1'), 'al-noor_2f_campus_20_1');
  assert.equal(toFirestoreDocId(''), 'doc');

  const localSchool = buildInstituteFromPreset({
    id: 'beaconhouse-main',
    name: 'Beaconhouse Main',
    principalName: 'Principal',
    email: 'p@beacon.edu',
    phone: '0300',
    address: 'Lahore',
    username: 'admin',
    password: 'pw',
    recoveryCode: 'REC-1',
    presetKey: 'k10',
  });

  // Uploading a local institute disambiguates its document ID with the user's UID prefix
  const uploadedLocal = prepareSchoolForCloudUpload(
    localSchool,
    'uid123456789',
    ' Owner@Gmail.com '
  );
  assert.equal(uploadedLocal.id, 'beaconhouse-main-uid12345');
  assert.equal(uploadedLocal.ownerUid, 'uid123456789');
  assert.equal(uploadedLocal.ownerEmail, 'owner@gmail.com');
  assert.deepEqual(uploadedLocal.allowedEmails, ['owner@gmail.com']);

  // Uploading a second time preserves the existing ownerUid, id, and authorized emails
  const withStaff: SchoolData = {
    ...uploadedLocal,
    allowedEmails: ['owner@gmail.com', 'teacher@gmail.com'],
  };
  const reuploaded = prepareSchoolForCloudUpload(
    withStaff,
    'uid999999999',
    'teacher@gmail.com'
  );
  assert.equal(reuploaded.id, 'beaconhouse-main-uid12345');
  assert.equal(reuploaded.ownerUid, 'uid123456789');
  assert.deepEqual(reuploaded.allowedEmails, ['owner@gmail.com', 'teacher@gmail.com']);

  // Importing a foreign cloud backup with forceRebindOwnership transfers ownership cleanly and caps at 30 emails
  const manyEmails = Array.from({ length: 35 }, (_, i) => `staff${i}@school.edu`);
  const foreignBackup: SchoolData = {
    ...localSchool,
    id: 'foreign-school',
    ownerUid: 'otherUid0000',
    ownerEmail: 'other@school.edu',
    allowedEmails: manyEmails,
  };
  const imported = prepareSchoolForCloudUpload(
    foreignBackup,
    'newOwner12345',
    'NewOwner@School.edu',
    { forceRebindOwnership: true }
  );
  assert.equal(imported.id, 'foreign-school-newOwner');
  assert.equal(imported.ownerUid, 'newOwner12345');
  assert.equal(imported.ownerEmail, 'newowner@school.edu');
  assert.equal(imported.allowedEmails?.length, 30);
  assert.equal(imported.allowedEmails?.[0], 'newowner@school.edu');
});

test('getLatestDateOrToday and getLatestMonthOrCurrent pick latest valid entry or fallback cleanly', () => {
  assert.equal(
    getLatestDateOrToday(['2026-11-20', '2026-11-24', 'invalid', undefined]),
    '2026-11-24'
  );
  assert.match(getLatestDateOrToday([]), /^\d{4}-\d{2}-\d{2}$/);

  assert.equal(
    getLatestMonthOrCurrent(['2026-09', '2026-11', 'bad', null]),
    '2026-11'
  );
  assert.match(getLatestMonthOrCurrent([]), /^\d{4}-\d{2}$/);
});

