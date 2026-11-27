import React, { useEffect, useState } from 'react';
import { Award, Eye, Trash2 } from 'lucide-react';
import type { CertificateRecord, CertificateType, SchoolData } from '../types/erp';
import { generateNextCertificateNo, normRoll } from '../utils/erpLogic';
import { PrintModal } from './PrintModal';
import { SchoolLogo, SchoolWatermark } from './SchoolLogo';

interface CertificatesViewProps {
  school: SchoolData;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
}

const CERT_TYPES: CertificateType[] = [
  'Character Certificate',
  'School Leaving Certificate',
  'Bonafide Certificate',
  'Merit Certificate',
];

export const CertificatesView: React.FC<CertificatesViewProps> = ({
  school,
  onUpdateSchool,
}) => {
  const [selectedRoll, setSelectedRoll] = useState(school.students[0]?.roll || '');
  const [certType, setCertType] = useState<CertificateType>('Character Certificate');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');
  const [previewCert, setPreviewCert] = useState<CertificateRecord | null>(null);

  useEffect(() => {
    if (school.students.length === 0) {
      if (selectedRoll !== '') setSelectedRoll('');
    } else if (!school.students.some((s) => normRoll(s.roll) === normRoll(selectedRoll))) {
      setSelectedRoll(school.students[0].roll);
    }
  }, [school.students, selectedRoll]);

  const handleIssueCertificate = (e: React.FormEvent) => {
    e.preventDefault();
    const st = school.students.find((s) => normRoll(s.roll) === normRoll(selectedRoll));
    if (!st) return;

    const certNo = generateNextCertificateNo(school.certificates);
    const activeSess =
      school.sessions.find((s) => s.active)?.name || '2026-2027';

    let bodyText = '';
    if (certType === 'Character Certificate') {
      bodyText = `This is to certify that ${st.name}, son/daughter of ${st.fatherName || 'Guardian'} (Roll No. ${st.roll}), is/was a bonafide student of ${st.className} at ${school.profile.name} during academic session ${activeSess}. Their moral character, discipline, and classroom conduct have remained exemplary.`;
    } else if (certType === 'School Leaving Certificate') {
      bodyText = `This certifies that ${st.name}, son/daughter of ${st.fatherName || 'Guardian'} (Roll No. ${st.roll}), attended ${school.profile.name} in ${st.className} from ${st.admissionDate} until ${issueDate}. All school dues have been cleared and the student is permitted to seek admission elsewhere.`;
    } else if (certType === 'Merit Certificate') {
      bodyText = `Awarded to ${st.name}, son/daughter of ${st.fatherName || 'Guardian'} (Roll No. ${st.roll}, ${st.className}), in recognition of outstanding academic achievement and dedication during the ${activeSess} academic session at ${school.profile.name}.`;
    } else {
      bodyText = `This is to certify that ${st.name}, son/daughter of ${st.fatherName || 'Guardian'} (Roll No. ${st.roll}), is a currently enrolled bonafide student of ${st.className} at ${school.profile.name} for the ${activeSess} academic session.`;
    }

    const record: CertificateRecord = {
      id: `cert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      certNo,
      roll: st.roll,
      // Snapshot student details so future edits or deletions never corrupt issued certificates
      studentName: st.name,
      fatherName: st.fatherName,
      className: st.className,
      type: certType,
      issueDate,
      remarks: remarks.trim(),
      bodyText,
    };

    onUpdateSchool((prev) => ({
      ...prev,
      certificates: [...prev.certificates, record],
    }));

    setRemarks('');
    // Synchronous preview open (no fragile setTimeout!)
    setPreviewCert(record);
  };

  const handleDeleteCertificate = (id: string) => {
    onUpdateSchool((prev) => ({
      ...prev,
      certificates: prev.certificates.filter((c) => c.id !== id),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Official Certificates
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Issued certificates preserve an immutable snapshot of student details and generate unique certificate numbers.
        </p>
      </div>

      {/* Issue Certificate Form */}
      <form
        onSubmit={handleIssueCertificate}
        className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">Issue New Certificate</h2>
        {school.students.length === 0 ? (
          <p className="text-xs text-slate-500">
            Add students before issuing official certificates.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div className="lg:col-span-2">
              <label htmlFor="certStudent" className="block text-xs font-medium text-slate-700 mb-1">
                Student
              </label>
              <select
                id="certStudent"
                value={selectedRoll}
                onChange={(e) => setSelectedRoll(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {school.students.map((s) => (
                  <option key={s.roll} value={s.roll}>
                    {s.roll} — {s.name} ({s.className})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="certType" className="block text-xs font-medium text-slate-700 mb-1">
                Certificate Type
              </label>
              <select
                id="certType"
                value={certType}
                onChange={(e) => setCertType(e.target.value as CertificateType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {CERT_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="certDate" className="block text-xs font-medium text-slate-700 mb-1">
                Issue Date
              </label>
              <input
                id="certDate"
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Award className="h-3.5 w-3.5" />
                Issue Certificate
              </button>
            </div>
            <div className="lg:col-span-5">
              <label htmlFor="certRemarks" className="block text-xs font-medium text-slate-700 mb-1">
                Citation / Remarks (Optional)
              </label>
              <input
                id="certRemarks"
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Secured 1st Position in Annual Examinations"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}
      </form>

      {/* Issued Certificates Ledger (.no-print ensures table never prints as an extra page) */}
      <div className="no-print rounded-xl border border-slate-200 bg-white overflow-hidden">
        {school.certificates.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            No certificates issued yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-medium">Cert No</th>
                  <th className="px-4 py-3 font-medium">Student (Snapshot)</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Issue Date</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...school.certificates].reverse().map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {cert.certNo}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{cert.studentName}</p>
                      <p className="font-mono text-slate-500">
                        Roll {cert.roll} · {cert.className}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{cert.type}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{cert.issueDate}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewCert(cert)}
                          aria-label={`View and print certificate ${cert.certNo}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3 w-3" />
                          View / Print
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCertificate(cert.id)}
                          aria-label={`Delete certificate ${cert.certNo}`}
                          className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Certificate Print Preview */}
      {previewCert && (
        <PrintModal
          title={`${previewCert.type} — ${previewCert.certNo}`}
          onClose={() => setPreviewCert(null)}
        >
          <div className="report-card-print relative overflow-hidden border-4 border-double border-slate-900 rounded-lg p-10 bg-white text-slate-900">
            <SchoolWatermark logoDataUrl={school.profile.logoDataUrl} />
            <div className="relative z-10">
              <div className="text-center border-b border-slate-300 pb-6 mb-8">
                <SchoolLogo
                  logoDataUrl={school.profile.logoDataUrl}
                  schoolName={school.profile.name}
                  sizeClass="h-16 w-16"
                  className="mx-auto mb-3"
                />
                <h1 className="font-display text-2xl font-bold tracking-tight uppercase">
                  {school.profile.name}
                </h1>
                <p className="text-xs text-slate-600 mt-1">{school.profile.address}</p>
                <p className="mt-4 font-display text-lg font-bold tracking-wide uppercase text-slate-900">
                  {previewCert.type}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs font-mono text-slate-600 mb-6">
                <span>Certificate No: {previewCert.certNo}</span>
                <span>Date of Issue: {previewCert.issueDate}</span>
              </div>

              <div className="space-y-4 text-sm leading-relaxed text-slate-800">
                <p>{previewCert.bodyText}</p>
                {previewCert.remarks && (
                  <p className="font-medium text-slate-900">
                    Special Citation: {previewCert.remarks}
                  </p>
                )}
              </div>

              <div className="mt-16 pt-6 flex items-end justify-between text-xs text-slate-600">
                <div>
                  <p className="font-mono">Roll No: {previewCert.roll}</p>
                  <p>Class: {previewCert.className}</p>
                </div>
                <div className="text-center">
                  <div className="w-48 border-b border-slate-900 mb-1" />
                  <p className="font-semibold text-slate-900">
                    {school.profile.principalName}
                  </p>
                  <p>Principal</p>
                </div>
              </div>
            </div>
          </div>
        </PrintModal>
      )}
    </div>
  );
};
