import React from 'react';
import { AlertCircle, AlertTriangle, Settings, ShieldAlert, WifiOff, X } from 'lucide-react';
import type { ClassifiedCloudError } from '../utils/cloudError';

export interface CloudToastState extends ClassifiedCloudError {
  id: number;
  isPermissionDenied?: boolean;
  showSecuritySettingsAction?: boolean;
}

interface CloudErrorToastProps {
  toast: CloudToastState | null;
  onViewSecuritySettings?: () => void;
  onDismiss: () => void;
}

export const CloudErrorToast: React.FC<CloudErrorToastProps> = ({
  toast,
  onViewSecuritySettings,
  onDismiss,
}) => {
  if (!toast) return null;

  const isPermission =
    toast.isPermissionDenied || toast.category === 'permission-denied';
  const isNetwork = !isPermission && toast.category === 'network';
  const isQuota = !isPermission && toast.category === 'quota';

  const containerStyle = isPermission
    ? 'border-red-300 bg-white text-slate-900 shadow-lg ring-1 ring-red-200/70'
    : isNetwork || isQuota
      ? 'border-amber-300 bg-white text-slate-900 shadow-lg ring-1 ring-amber-200/70'
      : 'border-slate-300 bg-white text-slate-900 shadow-lg ring-1 ring-slate-200/70';

  const headerBg = isPermission
    ? 'bg-red-50 border-b border-red-100'
    : isNetwork || isQuota
      ? 'bg-amber-50 border-b border-amber-100'
      : 'bg-slate-50 border-b border-slate-100';

  const Icon = isPermission
    ? ShieldAlert
    : isNetwork
      ? WifiOff
      : isQuota
        ? AlertTriangle
        : AlertCircle;

  const iconColor = isPermission
    ? 'text-red-600'
    : isNetwork || isQuota
      ? 'text-amber-600'
      : 'text-slate-700';

  const showSecurityAction =
    Boolean(toast.showSecuritySettingsAction ?? isPermission) &&
    Boolean(onViewSecuritySettings);

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="cloud-error-toast"
      data-error-category={isPermission ? 'permission-denied' : toast.category}
      className={`no-print fixed bottom-4 right-4 sm:top-5 sm:bottom-auto sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-md overflow-hidden rounded-xl border ${containerStyle}`}
    >
      <div className={`flex items-start justify-between gap-3 px-4 py-3 ${headerBg}`}>
        <div className="flex items-start gap-2.5 min-w-0">
          <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 leading-snug">
              {toast.title}
            </p>
            {toast.path && (
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 truncate">
                {toast.operationType ? `${toast.operationType} · ` : ''}
                {toast.path}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss cloud notification"
          className="rounded-md p-1 text-slate-400 hover:bg-white/80 hover:text-slate-700 shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="px-4 py-3 space-y-2.5 text-xs">
        <p className="text-slate-700 leading-relaxed">{toast.message}</p>

        {toast.instructions.length > 0 && (
          <ul className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-600">
            {toast.instructions.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="font-mono text-[10px] font-semibold text-slate-500 mt-0.5 shrink-0">
                  {idx + 1}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ul>
        )}

        {showSecurityAction && onViewSecuritySettings && (
          <div className="flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={() => {
                onViewSecuritySettings();
                onDismiss();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
            >
              <Settings className="h-3 w-3" />
              View Security Settings
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
