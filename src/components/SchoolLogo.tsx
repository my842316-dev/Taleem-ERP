import React, { useEffect, useState } from 'react';
import { School } from 'lucide-react';
import { getSchoolLogoUrl } from '../utils/erpLogic';

interface SchoolLogoProps {
  logoDataUrl?: string | null;
  schoolName: string;
  sizeClass?: string;
  className?: string;
}

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  logoDataUrl,
  schoolName,
  sizeClass = 'h-12 w-12',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = getSchoolLogoUrl(logoDataUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (imgFailed) {
    return (
      <div
        className={`${sizeClass} ${className} rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0`}
        aria-label={`${schoolName} logo`}
      >
        <School className="h-5 w-5 text-slate-600" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${schoolName} logo`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${sizeClass} ${className} rounded-lg object-contain border border-slate-200 bg-white shrink-0`}
    />
  );
};

interface SchoolWatermarkProps {
  logoDataUrl?: string | null;
  sizeClass?: string;
}

export const SchoolWatermark: React.FC<SchoolWatermarkProps> = ({
  logoDataUrl,
  sizeClass = 'h-64 w-64 sm:h-72 sm:w-72',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = getSchoolLogoUrl(logoDataUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (imgFailed) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
    >
      <img
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} object-contain opacity-[0.08] print:opacity-[0.09]`}
      />
    </div>
  );
};
