import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { formatFirebaseError } from '../../services/firebase';
import { GoogleMark } from '../../components/GoogleMark';

export const ConnectedAccountsSection: React.FC = () => {
  const {
    lang,
    t,
    user,
    linkedProviders,
    providerDetails,
    emailVerified,
    linkGoogleAccount,
    linkEmailAccount,
    unlinkAccountProvider,
    changeAccountPassword,
    reauthenticateWithGoogle,
    reauthenticateWithEmailPassword,
    sendResetEmail,
    resendVerification,
    refreshProfile,
    showToast,
  } = useApp();

  const hasGoogle = linkedProviders.includes('google.com');
  const hasPassword = linkedProviders.includes('password');
  const canUnlinkAny = linkedProviders.length > 1;

  const googleInfo = providerDetails.find((p) => p.providerId === 'google.com');
  const emailInfo = providerDetails.find((p) => p.providerId === 'password');
  const primaryEmail = emailInfo?.email || user?.email || '';

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');

  const [confirmUnlink, setConfirmUnlink] = useState<'google.com' | 'password' | null>(null);

  // Connect Email & Password form
  const [showLinkEmailForm, setShowLinkEmailForm] = useState(false);
  const [linkEmail, setLinkEmail] = useState(primaryEmail);
  const [linkPassword, setLinkPassword] = useState('');
  const [linkPasswordConfirm, setLinkPasswordConfirm] = useState('');
  const [showLinkPw, setShowLinkPw] = useState(false);

  // Change Password form
  const [showChangePwForm, setShowChangePwForm] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPwConfirm, setNewPwConfirm] = useState('');
  const [showChangePw, setShowChangePw] = useState(false);

  useEffect(() => {
    if (primaryEmail) {
      setLinkEmail((prev) => prev || primaryEmail);
    }
  }, [primaryEmail]);

  const handleActionError = (err: unknown) => {
    const code = (err as { code?: string })?.code || '';
    const msg = formatFirebaseError(err, lang);
    if (code === 'auth/requires-recent-login') {
      setNeedsReauth(true);
    }
    setErrorMsg(msg);
  };

  const handleConnectGoogle = async () => {
    setErrorMsg(null);
    setBusyAction('link-google');
    try {
      await linkGoogleAccount();
      setNeedsReauth(false);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!linkEmail.trim()) {
      setErrorMsg(lang === 'bn' ? 'সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid email address.');
      return;
    }
    if (linkPassword.length < 6) {
      setErrorMsg(lang === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.');
      return;
    }
    if (linkPassword !== linkPasswordConfirm) {
      setErrorMsg(lang === 'bn' ? 'পাসওয়ার্ড দুটি মেলেনি।' : 'Passwords do not match.');
      return;
    }
    setBusyAction('link-email');
    try {
      await linkEmailAccount(linkEmail, linkPassword);
      setLinkPassword('');
      setLinkPasswordConfirm('');
      setShowLinkEmailForm(false);
      setNeedsReauth(false);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnlink = async (providerId: 'google.com' | 'password') => {
    setErrorMsg(null);
    setBusyAction(`unlink-${providerId}`);
    try {
      await unlinkAccountProvider(providerId);
      setConfirmUnlink(null);
      setNeedsReauth(false);
      if (providerId === 'password') {
        setShowChangePwForm(false);
      }
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newPw.length < 6) {
      setErrorMsg(lang === 'bn' ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'New password must be at least 6 characters.');
      return;
    }
    if (newPw !== newPwConfirm) {
      setErrorMsg(lang === 'bn' ? 'নতুন পাসওয়ার্ড দুটি মেলেনি।' : 'New passwords do not match.');
      return;
    }
    setBusyAction('change-pw');
    try {
      await changeAccountPassword(newPw, currentPw || undefined);
      setCurrentPw('');
      setNewPw('');
      setNewPwConfirm('');
      setShowChangePwForm(false);
      setNeedsReauth(false);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendReset = async () => {
    if (!primaryEmail) return;
    setErrorMsg(null);
    setBusyAction('reset-pw');
    try {
      await sendResetEmail(primaryEmail);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleReauthGoogle = async () => {
    setErrorMsg(null);
    setBusyAction('reauth-google');
    try {
      await reauthenticateWithGoogle();
      setNeedsReauth(false);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleReauthEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reauthPassword) return;
    setErrorMsg(null);
    setBusyAction('reauth-email');
    try {
      await reauthenticateWithEmailPassword(reauthPassword);
      setReauthPassword('');
      setNeedsReauth(false);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshStatus = async () => {
    setErrorMsg(null);
    setBusyAction('refresh');
    try {
      await refreshProfile();
      showToast(lang === 'bn' ? 'অ্যাকাউন্টের তথ্য আপডেট হয়েছে।' : 'Account status refreshed.', 'info');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="app-surface rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-primary inline-flex items-center gap-2">
            <Link2 className="w-4 h-4 shrink-0" strokeWidth={2.4} />
            <span>{lang === 'bn' ? 'সংযুক্ত অ্যাকাউন্ট ও লগইন পদ্ধতি' : 'Connected Accounts & Sign-In'}</span>
          </h2>
          <p className="text-xs text-secondary leading-relaxed">
            {lang === 'bn'
              ? 'একই অ্যাকাউন্টে Email ও Google — দুটি লগইন পদ্ধতিই যুক্ত রাখতে পারবেন।'
              : 'Connect both Google and Email & Password to access this same account either way.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRefreshStatus()}
          disabled={busyAction !== null}
          className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} strokeWidth={2.4} />
          <span>{t.refresh}</span>
        </button>
      </div>

      {errorMsg && (
        <div
          className="p-3.5 rounded-2xl text-xs font-bold app-surface-alt flex items-start gap-2.5"
          style={{ color: 'var(--status-err)' }}
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.4} />
          <span className="leading-relaxed">{errorMsg}</span>
        </div>
      )}

      {needsReauth && (
        <div className="app-surface-alt rounded-2xl p-4 space-y-3 border app-border">
          <div className="space-y-0.5">
            <p className="text-xs font-extrabold text-primary inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" strokeWidth={2.4} />
              <span>{lang === 'bn' ? 'পরিচয় যাচাই প্রয়োজন' : 'Verify Your Identity'}</span>
            </p>
            <p className="text-xs text-secondary">
              {lang === 'bn'
                ? 'এই পরিবর্তনের আগে অনুগ্রহ করে আবার আপনার পরিচয় যাচাই করুন, তারপর কাজটি পুনরায় চেষ্টা করুন।'
                : 'Please re-verify your identity before making this sign-in change, then retry.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {hasGoogle && (
              <button
                type="button"
                onClick={() => void handleReauthGoogle()}
                disabled={busyAction !== null}
                className="btn-secondary inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
              >
                <GoogleMark className="w-4 h-4" />
                <span>{lang === 'bn' ? 'Google দিয়ে যাচাই' : 'Verify with Google'}</span>
              </button>
            )}
            {hasPassword && (
              <form onSubmit={(e) => void handleReauthEmail(e)} className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <input
                  type="password"
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder={lang === 'bn' ? 'বর্তমান পাসওয়ার্ড' : 'Current password'}
                  className="app-input flex-1 min-w-[140px] px-3.5 py-2 rounded-2xl text-xs"
                  required
                />
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="btn-primary px-4 py-2 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
                >
                  {lang === 'bn' ? 'যাচাই করুন' : 'Verify'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <div className="space-y-3">
        {/* Google Sign-In Provider Card */}
        <div className="app-surface-alt rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl app-surface flex items-center justify-center shrink-0">
                <GoogleMark className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-extrabold text-primary">
                  {lang === 'bn' ? 'Google সাইন-ইন' : 'Google Sign-In'}
                </p>
                <p className="text-xs text-secondary truncate">
                  {hasGoogle
                    ? googleInfo?.email || user?.email || (lang === 'bn' ? 'সংযুক্ত' : 'Connected')
                    : lang === 'bn'
                    ? 'সংযুক্ত নয় — এক ক্লিকে লগইন করতে যুক্ত করুন'
                    : 'Not connected — link Google for one-tap sign-in'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {hasGoogle ? (
                <>
                  <span
                    className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-xl app-surface"
                    style={{ color: 'var(--status-ok, #16a34a)' }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.4} />
                    {lang === 'bn' ? 'সংযুক্ত' : 'Connected'}
                  </span>
                  {canUnlinkAny ? (
                    confirmUnlink === 'google.com' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleUnlink('google.com')}
                          disabled={busyAction !== null}
                          className="btn-accent-danger px-3 py-1.5 rounded-xl text-xs cursor-pointer disabled:opacity-60"
                        >
                          {busyAction === 'unlink-google.com' ? '...' : lang === 'bn' ? 'নিশ্চিত করুন' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmUnlink(null)}
                          className="btn-secondary px-3 py-1.5 rounded-xl text-xs cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUnlink('google.com')}
                        disabled={busyAction !== null}
                        className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
                      >
                        <Unlink className="w-3.5 h-3.5" strokeWidth={2.4} />
                        <span>{lang === 'bn' ? 'বিচ্ছিন্ন' : 'Disconnect'}</span>
                      </button>
                    )
                  ) : (
                    <span className="text-xs font-semibold text-muted">
                      {lang === 'bn' ? 'একমাত্র পদ্ধতি' : 'Primary method'}
                    </span>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleConnectGoogle()}
                  disabled={busyAction !== null}
                  className="btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
                >
                  <GoogleMark className="w-4 h-4" />
                  <span>{busyAction === 'link-google' ? '...' : lang === 'bn' ? 'Google যুক্ত করুন' : 'Connect Google'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Email & Password Provider Card */}
        <div className="app-surface-alt rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl app-surface flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5 text-primary" strokeWidth={2.3} />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-extrabold text-primary">
                  {lang === 'bn' ? 'ইমেইল ও পাসওয়ার্ড' : 'Email & Password'}
                </p>
                <p className="text-xs text-secondary truncate">
                  {hasPassword
                    ? `${primaryEmail} · ${
                        emailVerified
                          ? lang === 'bn'
                            ? 'যাচাইকৃত'
                            : 'Verified'
                          : lang === 'bn'
                          ? 'যাচাই বাকি'
                          : 'Unverified'
                      }`
                    : lang === 'bn'
                    ? 'সংযুক্ত নয় — ইমেইল ও পাসওয়ার্ড লগইন যোগ করুন'
                    : 'Not connected — add an email & password fallback'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {hasPassword ? (
                <>
                  <span
                    className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-xl app-surface"
                    style={{ color: 'var(--status-ok, #16a34a)' }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.4} />
                    {lang === 'bn' ? 'সংযুক্ত' : 'Connected'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangePwForm((v) => !v);
                      setErrorMsg(null);
                    }}
                    className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" strokeWidth={2.4} />
                    <span>{lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}</span>
                  </button>
                  {canUnlinkAny ? (
                    confirmUnlink === 'password' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleUnlink('password')}
                          disabled={busyAction !== null}
                          className="btn-accent-danger px-3 py-1.5 rounded-xl text-xs cursor-pointer disabled:opacity-60"
                        >
                          {busyAction === 'unlink-password' ? '...' : lang === 'bn' ? 'নিশ্চিত করুন' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmUnlink(null)}
                          className="btn-secondary px-3 py-1.5 rounded-xl text-xs cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUnlink('password')}
                        disabled={busyAction !== null}
                        className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
                      >
                        <Unlink className="w-3.5 h-3.5" strokeWidth={2.4} />
                        <span>{lang === 'bn' ? 'বিচ্ছিন্ন' : 'Disconnect'}</span>
                      </button>
                    )
                  ) : (
                    <span className="text-xs font-semibold text-muted">
                      {lang === 'bn' ? 'একমাত্র পদ্ধতি' : 'Primary method'}
                    </span>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowLinkEmailForm((v) => !v);
                    setErrorMsg(null);
                  }}
                  className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" strokeWidth={2.4} />
                  <span>{showLinkEmailForm ? t.cancel : lang === 'bn' ? 'পাসওয়ার্ড / ইমেইল সেট করুন' : 'Set Password'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Email verification prompt when unverified */}
          {!emailVerified && primaryEmail && (
            <div className="pt-3 border-t app-border flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-secondary">
                {lang === 'bn'
                  ? 'আপনার ইমেইল এখনো যাচাই করা হয়নি।'
                  : 'Your email address is not verified yet.'}
              </span>
              <button
                type="button"
                onClick={() => void resendVerification()}
                className="btn-secondary px-3.5 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                {t.resendVerify}
              </button>
            </div>
          )}

          {/* Inline Connect Email & Password Form */}
          {!hasPassword && showLinkEmailForm && (
            <form onSubmit={(e) => void handleConnectEmail(e)} className="pt-3 border-t app-border space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-secondary mb-1.5">
                    {t.auth.email}
                  </label>
                  <input
                    type="email"
                    required
                    value={linkEmail}
                    onChange={(e) => setLinkEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="app-input w-full px-4 py-2.5 rounded-2xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-secondary mb-1.5">
                    {lang === 'bn' ? 'নতুন পাসওয়ার্ড' : 'Create Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showLinkPw ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={linkPassword}
                      onChange={(e) => setLinkPassword(e.target.value)}
                      placeholder={lang === 'bn' ? 'কমপক্ষে ৬ অক্ষর' : 'At least 6 characters'}
                      className="app-input w-full px-4 py-2.5 pr-10 rounded-2xl text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLinkPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-primary cursor-pointer"
                      aria-label={showLinkPw ? 'Hide password' : 'Show password'}
                    >
                      {showLinkPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-secondary mb-1.5">
                    {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                  </label>
                  <input
                    type={showLinkPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={linkPasswordConfirm}
                    onChange={(e) => setLinkPasswordConfirm(e.target.value)}
                    placeholder={lang === 'bn' ? 'পুনরায় লিখুন' : 'Repeat password'}
                    className="app-input w-full px-4 py-2.5 rounded-2xl text-sm"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowLinkEmailForm(false);
                    setErrorMsg(null);
                  }}
                  className="btn-secondary px-4 py-2 rounded-2xl text-xs cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="btn-primary px-5 py-2 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'link-email' ? '...' : lang === 'bn' ? 'পাসওয়ার্ড সংরক্ষণ ও যুক্ত করুন' : 'Save Password & Connect'}
                </button>
              </div>
            </form>
          )}

          {/* Inline Change Password Form */}
          {hasPassword && showChangePwForm && (
            <form onSubmit={(e) => void handleChangePassword(e)} className="pt-3 border-t app-border space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-secondary mb-1.5">
                    {lang === 'bn' ? 'বর্তমান পাসওয়ার্ড (ঐচ্ছিক যদি সম্প্রতি লগইন করে থাকেন)' : 'Current Password (optional if recently signed in)'}
                  </label>
                  <input
                    type={showChangePw ? 'text' : 'password'}
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder="••••••"
                    className="app-input w-full px-4 py-2.5 rounded-2xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-secondary mb-1.5">
                    {lang === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showChangePw ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder={lang === 'bn' ? 'কমপক্ষে ৬ অক্ষর' : 'At least 6 characters'}
                      className="app-input w-full px-4 py-2.5 pr-10 rounded-2xl text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowChangePw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-primary cursor-pointer"
                      aria-label={showChangePw ? 'Hide password' : 'Show password'}
                    >
                      {showChangePw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-secondary mb-1.5">
                    {lang === 'bn' ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm New Password'}
                  </label>
                  <input
                    type={showChangePw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPwConfirm}
                    onChange={(e) => setNewPwConfirm(e.target.value)}
                    placeholder={lang === 'bn' ? 'পুনরায় লিখুন' : 'Repeat new password'}
                    className="app-input w-full px-4 py-2.5 rounded-2xl text-sm"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleSendReset()}
                  disabled={busyAction !== null}
                  className="text-xs font-bold text-secondary underline hover:text-primary cursor-pointer disabled:opacity-60"
                >
                  {lang === 'bn' ? 'ইমেইলে রিসেট লিংক পাঠান' : 'Send password reset email'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangePwForm(false);
                      setErrorMsg(null);
                    }}
                    className="btn-secondary px-4 py-2 rounded-2xl text-xs cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="btn-primary px-5 py-2 rounded-2xl text-xs cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'change-pw' ? '...' : lang === 'bn' ? 'পাসওয়ার্ড সংরক্ষণ' : 'Save Password'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      <p className="text-xs text-muted leading-relaxed">
        {lang === 'bn'
          ? 'টিপস: Google ও Email উভয় পদ্ধতি যুক্ত রাখলে যেকোনো ডিভাইস থেকে সহজেই লগইন করা যাবে। Email/Password চালু না থাকলে Firebase Console → Authentication → Sign-in method থেকে এটি সক্রিয় করুন।'
          : 'Tip: Keeping both Google and Email connected lets you sign in from any device. If Email/Password is not enabled yet, turn it on in Firebase Console → Authentication → Sign-in method.'}
      </p>
    </section>
  );
};
