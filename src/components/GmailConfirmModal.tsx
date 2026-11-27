import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Send, X } from 'lucide-react';
import { isValidEmailAddress, type GmailDraft } from '../utils/gmailMime';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GmailConfirmModalProps {
  draft: GmailDraft | null;
  gmailConnected: boolean;
  gmailSenderEmail?: string | null;
  connectingGmail?: boolean;
  onConnectGmail: () => Promise<boolean>;
  onSend: (finalDraft: GmailDraft) => Promise<void>;
  onClose: () => void;
}

export const GmailConfirmModal: React.FC<GmailConfirmModalProps> = ({
  draft,
  gmailConnected,
  gmailSenderEmail,
  connectingGmail = false,
  onConnectGmail,
  onSend,
  onClose,
}) => {
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sentTo, setSentTo] = useState('');

  useEffect(() => {
    if (!draft) return;
    setTo(draft.to);
    setSubject(draft.subject);
    setBodyText(draft.bodyText);
    setErrorMsg('');
    setSentTo('');
    setSending(false);
  }, [draft]);

  if (!draft) return null;

  const handleConfirmSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanTo = to.trim();
    if (!isValidEmailAddress(cleanTo)) {
      setErrorMsg('Enter a valid recipient Gmail / email address.');
      return;
    }
    if (!subject.trim()) {
      setErrorMsg('Email subject is required.');
      return;
    }
    if (!bodyText.trim()) {
      setErrorMsg('Email message body cannot be empty.');
      return;
    }
    if (!gmailConnected) {
      setErrorMsg('Connect your Google account for Gmail sending first.');
      return;
    }

    setSending(true);
    try {
      await onSend({
        ...draft,
        to: cleanTo,
        subject: subject.trim(),
        bodyText: bodyText.trim(),
      });
      setSentTo(cleanTo);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to send confirmation via Gmail.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Gmail Confirmation Email"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Mail className="h-4 w-4 text-slate-700 shrink-0" />
              Confirm &amp; Send Gmail Confirmation
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 truncate">{draft.contextLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Gmail confirmation dialog"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirmSend} className="p-6 space-y-4">
          {/* Sender / Gmail Connection Status */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">
                {gmailConnected
                  ? `Sending from: ${gmailSenderEmail || 'Connected Gmail account'}`
                  : 'Connect Gmail to send this confirmation email'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {gmailConnected
                  ? 'Review the recipient and message details below before confirming delivery.'
                  : 'Sign in with Google to grant permission to send this confirmation email from your Gmail.'}
              </p>
            </div>
            {!gmailConnected && (
              <div className="shrink-0">
                <GoogleSignInButton
                  onClick={() => void onConnectGmail()}
                  disabled={connectingGmail}
                  label={connectingGmail ? 'Connecting...' : 'Sign in with Google'}
                />
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
            >
              {errorMsg}
            </div>
          )}

          {sentTo ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Confirmation email sent via Gmail</p>
                  <p className="mt-0.5">
                    Delivered to <span className="font-mono">{sentTo}</span>.
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="gmailConfirmTo" className="block text-xs font-medium text-slate-700 mb-1">
                  Recipient Email (To) *
                </label>
                <input
                  id="gmailConfirmTo"
                  type="email"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="recipient@gmail.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="gmailConfirmSubject"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Subject *
                </label>
                <input
                  id="gmailConfirmSubject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="gmailConfirmBody"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Confirmation Message *
                </label>
                <textarea
                  id="gmailConfirmBody"
                  rows={8}
                  required
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!gmailConnected || sending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sending ? 'Sending...' : 'Confirm & Send via Gmail'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
