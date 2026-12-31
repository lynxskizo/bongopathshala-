import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatFirebaseError } from '../services/firebase';
import { GoogleMark } from './GoogleMark';
import { ModalPortal } from './ModalPortal';

function getPasswordStrength(pw: string): { score: number; labelBn: string; labelEn: string; color: string } {
  if (!pw) return { score: 0, labelBn: '', labelEn: '', color: 'var(--border-subtle)' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score: 1, labelBn: 'দুর্বল', labelEn: 'Weak', color: 'var(--status-err)' };
  if (score === 2) return { score: 2, labelBn: 'মাঝারি', labelEn: 'Fair', color: 'var(--status-warn)' };
  if (score === 3) return { score: 3, labelBn: 'ভালো', labelEn: 'Good', color: 'var(--accent)' };
  return { score: 4, labelBn: 'শক্তিশালী', labelEn: 'Strong', color: 'var(--status-ok, #16a34a)' };
}

export const SetPasswordPromptModal: React.FC = () => {
  const { lang, t, user, linkEmailAccount, dismissPasswordSetup } = useApp();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const email = user?.email || '';
  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email) return;
    if (password.length < 6) {
      setErrorMsg(lang === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(lang === 'bn' ? 'পাসওয়ার্ড দুটি মেলেনি।' : 'Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await linkEmailAccount(email, password);
      dismissPasswordSetup();
    } catch (err) {
      setErrorMsg(formatFirebaseError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/50 touch-none">
        <div className="glass-modal rounded-3xl max-w-md w-full p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto overscroll-contain touch-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 app-surface-alt px-3 py-1.5 rounded-2xl text-xs font-bold text-primary">
              <GoogleMark className="w-4 h-4" />
              <span>+</span>
              <Mail className="w-4 h-4" strokeWidth={2.3} />
              <span>{lang === 'bn' ? 'Google ও Email যুক্ত করুন' : 'Connect Google + Email'}</span>
            </div>
            <h2 className="text-xl font-extrabold text-primary pt-1">
              {lang === 'bn' ? 'প্রথমবার লগইনের জন্য পাসওয়ার্ড সেট করুন' : 'Set a password for your account'}
            </h2>
            <p className="text-xs text-secondary leading-relaxed">
              {lang === 'bn'
                ? 'একটি পাসওয়ার্ড সেট করলে Google ছাড়াও সরাসরি ইমেইল ও পাসওয়ার্ড দিয়ে এই একই অ্যাকাউন্টে লগইন করতে পারবেন।'
                : 'Setting a password lets you sign in with Email & Password in addition to Google on this same account.'}
            </p>
          </div>
          <button
            type="button"
            onClick={dismissPasswordSetup}
            className="btn-secondary p-2 rounded-xl cursor-pointer shrink-0"
            aria-label={t.close}
          >
            <X className="w-4 h-4" strokeWidth={2.4} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="app-surface-alt rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-muted">{t.auth.email}</p>
              <p className="text-xs font-extrabold text-primary truncate">{email}</p>
            </div>
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--status-ok, #16a34a)' }} strokeWidth={2.4} />
          </div>

          <div>
            <label className="block text-xs font-bold text-secondary mb-1.5">
              {lang === 'bn' ? 'নতুন পাসওয়ার্ড' : 'Create Password'}
            </label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={lang === 'bn' ? 'কমপক্ষে ৬ অক্ষর' : 'At least 6 characters'}
                className="app-input w-full px-4 py-3 pr-10 rounded-2xl text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-primary cursor-pointer"
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {password && (
              <div className="mt-2 space-y-1">
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((lvl) => (
                    <div
                      key={lvl}
                      className="h-1.5 rounded-full transition-all"
                      style={{
                        background: strength.score >= lvl ? strength.color : 'var(--border-subtle)',
                      }}
                    />
                  ))}
                </div>
                <p className="text-[11px] font-bold" style={{ color: strength.color }}>
                  {lang === 'bn' ? strength.labelBn : strength.labelEn}
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-secondary mb-1.5">
              {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
            </label>
            <input
              type={showPw ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={lang === 'bn' ? 'পুনরায় পাসওয়ার্ড লিখুন' : 'Repeat password'}
              className="app-input w-full px-4 py-3 rounded-2xl text-sm"
            />
          </div>

          {errorMsg && (
            <div
              className="p-3 rounded-2xl text-xs font-bold app-surface-alt flex items-start gap-2"
              style={{ color: 'var(--status-err)' }}
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.4} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
            <button
              type="button"
              onClick={dismissPasswordSetup}
              className="btn-secondary px-4 py-2.5 rounded-2xl text-xs cursor-pointer"
            >
              {lang === 'bn' ? 'পরে সেট করব' : 'Skip for now'}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" strokeWidth={2.4} />
              <span>{busy ? '...' : lang === 'bn' ? 'পাসওয়ার্ড সেট ও যুক্ত করুন' : 'Set Password & Connect'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
};
