export type UserRole = 'principal' | 'teacher' | 'student';

export type InstituteType =
  | 'montessori'
  | 'primary'
  | 'k10'
  | 'k12'
  | 'college'
  | 'academy'
  | 'madrasa';

export type AttendanceStatus = 'Present' | 'Absent' | 'Leave';

export type PeriodicTestType = 'Daily' | 'Weekly' | 'Monthly';

export type CertificateType = 'Character Certificate' | 'School Leaving Certificate' | 'Bonafide Certificate' | 'Merit Certificate';

export type NavSection =
  | 'dashboard'
  | 'students'
  | 'teachers'
  | 'attendance'
  | 'periodic-marks'
  | 'results'
  | 'fees'
  | 'salaries'
  | 'certificates'
  | 'settings';

export interface SessionRecord {
  id: string;
  name: string;
  start: string; // YYYY-MM-DD or ''
  end: string;   // YYYY-MM-DD or ''
  active: boolean;
}

export interface Student {
  roll: string;
  name: string;
  fatherName: string;
  className: string;
  section: string;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  phone: string;
  address: string;
  cnic: string; // B-Form / CNIC
  monthlyFee: number;
  admissionDate: string;
  status: 'Active' | 'Graduated';
  portalPassword?: string;
  portalEmail?: string;
  bFormDataUrl?: string;
  bFormFileName?: string;
}

export interface StudentPortalSyncRecord {
  id: string;
  schoolId: string;
  portalEmail: string;
  instituteProfile: SchoolProfile;
  currency?: string;
  sessions: SessionRecord[];
  student: Student;
  studentAttendance: StudentAttendanceRecord[];
  periodicMarks: PeriodicMarkRecord[];
  results: ResultRecord[];
  fees: FeeRecord[];
  certificates: CertificateRecord[];
}

export interface Teacher {
  id: string;
  name: string;
  subject: string;
  classes: string[];
  salary: number;
  phone: string;
  cnic: string;
  joiningDate: string;
  username: string;
  password: string;
  cvDataUrl?: string;
  cvFileName?: string;
}

export interface StudentAttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  className: string;
  roll: string;
  status: AttendanceStatus;
}

export interface TeacherAttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  teacherId: string;
  status: AttendanceStatus;
}

export interface PeriodicMarkEntry {
  roll: string;
  marks: number;
}

export interface PeriodicMarkRecord {
  id: string;
  date: string; // YYYY-MM-DD
  type: PeriodicTestType;
  className: string;
  subject: string;
  totalMarks: number;
  entries: PeriodicMarkEntry[];
}

export interface ResultRecord {
  id: string;
  roll: string;
  term: string;
  subject: string;
  obtained: number;
  total: number;
  date: string;
}

export interface FeeRecord {
  id: string;
  receiptNo: string;
  roll: string;
  month: string; // YYYY-MM
  amount: number;
  status: 'Paid' | 'Partial';
  date: string;
  remarks: string;
}

export interface SalaryRecord {
  id: string;
  slipNo: string;
  teacherId: string;
  teacherName: string;
  month: string; // YYYY-MM
  baseSalary: number;
  deductions: number;
  bonus: number;
  netPaid: number;
  date: string;
  remarks: string;
}

export interface CertificateRecord {
  id: string;
  certNo: string;
  roll: string;
  studentName: string;
  fatherName: string;
  className: string;
  type: CertificateType;
  issueDate: string;
  remarks: string;
  bodyText: string;
}

export interface SchoolProfile {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  principalName: string;
  logoDataUrl?: string;
}

export interface PrincipalAccount {
  username: string;
  password: string;
  email: string;
  recoveryCode: string;
}

export interface SchoolData {
  id: string;
  ownerUid?: string;
  ownerEmail?: string;
  allowedEmails?: string[];
  instituteType?: InstituteType;
  currency?: string;
  profile: SchoolProfile;
  principal: PrincipalAccount;
  classes: string[];
  sections?: string[];
  subjects?: string[];
  terms?: string[];
  defaultMonthlyFee?: number;
  sessions: SessionRecord[];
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

export interface ErpDatabase {
  schools: Record<string, SchoolData>;
}

export interface AuthSession {
  schoolId: string;
  role: UserRole;
  username: string;
  teacherId?: string;
  studentRoll?: string;
  isCloudStudent?: boolean;
}
