import React, { useState } from 'react';
import { Check, ArrowRight, ArrowLeft, Eye, EyeOff, KeyRound, Mail, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatFirebaseError } from '../services/firebase';
import { ACADEMIC_GROUPS, ACADEMIC_LEVELS, SUBJECT_CATALOG } from '../data/curriculumCatalog';
import { GoogleMark } from './GoogleMark';
import { ModalPortal } from './ModalPortal';

function getStrength(pw: string): { score: number; labelBn: string; labelEn: string; color: string } {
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

export const OnboardingModal: React.FC = () => {
  const {
    lang,
    setLang,
    user,
    profile,
    linkedProviders,
    linkEmailAccount,
    linkGoogleAccount,
    dismissPasswordSetup,
    saveProfile,
    showToast,
  } = useApp();

  const hasGoogle = linkedProviders.includes('google.com');
  const hasPassword = linkedProviders.includes('password');
  const needsAccountLinkStep = Boolean(user?.email && (!hasPassword || !hasGoogle));
  const totalSteps = needsAccountLinkStep ? 4 : 3;
  const lastStepIndex = totalSteps - 1;

  const [step, setStep] = useState(0);
  const [levelId, setLevelId] = useState(profile?.educationLevel || 'secondary');
  const [classId, setClassId] = useState(profile?.classId || 'class-9');
  const [groupName, setGroupName] = useState(profile?.groupName || 'science');
  const [institution, setInstitution] = useState(profile?.institution || '');
  const [subjects, setSubjects] = useState<string[]>(
    profile?.selectedSubjects && profile.selectedSubjects.length > 0
      ? profile.selectedSubjects
      : ['bangla', 'english', 'mathematics', 'physics', 'ict']
  );

  // First-time password setup state (Google users)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [authStepError, setAuthStepError] = useState<string | null>(null);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedLevel = ACADEMIC_LEVELS.find((l) => l.id === levelId) || ACADEMIC_LEVELS[1];
  const selectedClass = selectedLevel.classes.find((c) => c.id === classId) || selectedLevel.classes[0];
  const strength = getStrength(newPassword);

  const toggleSubject = (id: string) => {
    setSubjects((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const completeProfile = async () => {
    await saveProfile({
      educationLevel: levelId,
      classId: selectedClass.id,
      groupName: selectedClass.hasGroups ? groupName : 'general',
      institution: institution.trim(),
      selectedSubjects: subjects,
      preferredLanguage: lang,
      onboardingComplete: true,
    });
    dismissPasswordSetup();
    showToast(
      lang === 'bn' ? 'আপনার শিক্ষামূলক প্রোফাইল সংরক্ষিত হয়েছে।' : 'Your academic profile is ready.',
      'success'
    );
  };

  const finishOnboarding = async (skipAccountLink = false) => {
    setAuthStepError(null);
    setSaving(true);
    try {
      if (!skipAccountLink && step === 3 && !hasPassword && newPassword && user?.email) {
        if (newPassword.length < 6) {
          throw new Error(lang === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.');
        }
        if (newPassword !== confirmPassword) {
          throw new Error(lang === 'bn' ? 'পাসওয়ার্ড দুটি মেলেনি।' : 'Passwords do not match.');
        }
        try {
          await linkEmailAccount(user.email, newPassword);
        } catch (linkErr) {
          const code = (linkErr as { code?: string })?.code || '';
          const msg = formatFirebaseError(linkErr, lang);
          if (code === 'auth/operation-not-allowed') {
            // Still save the user's onboarding profile so they are never locked out, and surface clear instruction
            await completeProfile();
            showToast(msg, 'error');
            return;
          }
          throw linkErr;
        }
      }
      await completeProfile();
    } catch (err) {
      const msg = formatFirebaseError(err, lang);
      if (step === 3 && !skipAccountLink) {
        setAuthStepError(msg);
      } else {
        showToast(msg, 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConnectGoogleInOnboarding = async () => {
    setAuthStepError(null);
    setLinkingGoogle(true);
    try {
      await linkGoogleAccount();
    } catch (err) {
      setAuthStepError(formatFirebaseError(err, lang));
    } finally {
      setLinkingGoogle(false);
    }
  };

  const stepLabel =
    lang === 'bn'
      ? `ধাপ ${['১', '২', '৩', '৪'][step] || step + 1} / ${['১', '২', '৩', '৪'][totalSteps - 1] || totalSteps}`
      : `Step ${step + 1} of ${totalSteps}`;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/50 touch-none">
        <div className="glass-modal rounded-3xl max-w-xl w-full p-6 md:p-8 space-y-6 max-h-[90vh] overflow-y-auto overscroll-contain touch-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-muted">{stepLabel}</p>
            <h2 className="text-xl font-extrabold text-primary">
              {step === 0
                ? lang === 'bn'
                  ? 'আপনার শিক্ষাস্তর ও শ্রেণি নির্বাচন করুন'
                  : 'Select your academic level & class'
                : step === 1
                ? lang === 'bn'
                  ? 'বিভাগ ও বিষয় বেছে নিন'
                  : 'Choose your group & subjects'
                : step === 2
                ? lang === 'bn'
                  ? 'ভাষা ও প্রতিষ্ঠান সম্পন্ন করুন'
                  : 'Language & institution'
                : !hasPassword
                ? lang === 'bn'
                  ? 'পাসওয়ার্ড সেট করুন ও Email যুক্ত করুন'
                  : 'Set a password & connect Email'
                : lang === 'bn'
                ? 'Google অ্যাকাউন্ট যুক্ত করুন'
                : 'Connect your Google account'}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 pt-1 shrink-0">
            {Array.from({ length: totalSteps }).map((_, idx) => (
              <span
                key={idx}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: idx === step ? '22px' : '8px',
                  background: idx <= step ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              />
            ))}
          </div>
        </div>

        {step === 0 && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-2.5">
              {ACADEMIC_LEVELS.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => {
                    setLevelId(lvl.id);
                    setClassId(lvl.classes[0].id);
                  }}
                  className={`p-3.5 rounded-2xl text-left text-sm font-medium cursor-pointer transition-colors ${
                    levelId === lvl.id ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  {lang === 'bn' ? lvl.nameBn : lvl.nameEn}
                </button>
              ))}
            </div>
            <div className="pt-2 border-t app-border">
              <p className="text-xs font-medium text-muted mb-2.5">
                {lang === 'bn' ? 'শ্রেণি / ক্যাটাগরি' : 'Class / Category'}
              </p>
              <div className="flex flex-wrap gap-2">
                {selectedLevel.classes.map((cls) => (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setClassId(cls.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                      classId === cls.id ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    {lang === 'bn' ? cls.nameBn : cls.nameEn}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            {selectedClass.hasGroups && (
              <div>
                <p className="text-xs font-medium text-muted mb-2">
                  {lang === 'bn' ? 'একাডেমিক বিভাগ' : 'Academic Group'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {ACADEMIC_GROUPS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGroupName(g.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                        groupName === g.id ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {lang === 'bn' ? g.nameBn : g.nameEn}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-muted mb-2">
                {lang === 'bn' ? 'পছন্দের বিষয়সমূহ নির্বাচন করুন' : 'Select your subjects'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SUBJECT_CATALOG.map((subj) => {
                  const active = subjects.includes(subj.id);
                  return (
                    <button
                      key={subj.id}
                      type="button"
                      onClick={() => toggleSubject(subj.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 cursor-pointer ${
                        active ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      <span className="truncate">{lang === 'bn' ? subj.nameBn : subj.nameEn}</span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-secondary mb-2">
                {lang === 'bn' ? 'প্রধান ভাষা' : 'Preferred Language'}
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setLang('bn')}
                  className={`flex-1 py-2.5 rounded-2xl text-sm font-medium cursor-pointer ${
                    lang === 'bn' ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  বাংলা (ডিফল্ট)
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`flex-1 py-2.5 rounded-2xl text-sm font-medium cursor-pointer ${
                    lang === 'en' ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-secondary mb-1.5">
                {lang === 'bn' ? 'শিক্ষা প্রতিষ্ঠান (ঐচ্ছিক)' : 'Institution (Optional)'}
              </label>
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder={lang === 'bn' ? 'যেমন: ঢাকা কলেজ' : 'e.g. Dhaka College'}
                className="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="app-surface-alt rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl app-surface flex items-center justify-center shrink-0">
                  {!hasPassword ? <GoogleMark className="w-5 h-5" /> : <Mail className="w-5 h-5 text-primary" strokeWidth={2.3} />}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-primary truncate">{user?.email}</p>
                  <p className="text-[11px] text-secondary">
                    {hasGoogle && hasPassword
                      ? lang === 'bn'
                        ? 'Google ও Email দুটিই সংযুক্ত আছে'
                        : 'Both Google & Email are connected'
                      : !hasPassword
                      ? lang === 'bn'
                        ? 'Google দিয়ে যুক্ত — চাইলে পাসওয়ার্ড সেট করুন'
                        : 'Signed in with Google — add a password below'
                      : lang === 'bn'
                      ? 'Email দিয়ে যুক্ত — চাইলে Google যুক্ত করুন'
                      : 'Signed in with Email — link Google for 1-tap login'}
                  </p>
                </div>
              </div>
              {hasGoogle && hasPassword && (
                <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'var(--status-ok, #16a34a)' }} strokeWidth={2.4} />
              )}
            </div>

            {!hasPassword ? (
              <div className="space-y-3">
                <p className="text-xs text-secondary leading-relaxed">
                  {lang === 'bn'
                    ? 'প্রথমবার Google দিয়ে নিবন্ধন করেছেন! এখনই একটি পাসওয়ার্ড সেট করলে ভবিষ্যতে Email ও Google — দুটি দিয়েই লগইন করতে পারবেন। চাইলে এটি বাদ দিয়ে পরে সেটিংস থেকেও করতে পারবেন।'
                    : 'Welcome! Since this is your first Google sign-in, set an optional password so you can log in with either Google or Email & Password anytime.'}
                </p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-secondary mb-1.5">
                      {lang === 'bn' ? 'নতুন পাসওয়ার্ড' : 'Create Password'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={lang === 'bn' ? 'কমপক্ষে ৬ অক্ষর' : 'At least 6 characters'}
                        className="app-input w-full px-3.5 py-2.5 pr-10 rounded-2xl text-sm"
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
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-secondary mb-1.5">
                      {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                    </label>
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={lang === 'bn' ? 'পুনরায় লিখুন' : 'Repeat password'}
                      className="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
                    />
                  </div>
                </div>
                {newPassword && (
                  <div className="space-y-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((lvl) => (
                        <div
                          key={lvl}
                          className="h-1.5 rounded-full transition-all"
                          style={{ background: strength.score >= lvl ? strength.color : 'var(--border-subtle)' }}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] font-bold" style={{ color: strength.color }}>
                      {lang === 'bn' ? strength.labelBn : strength.labelEn}
                    </p>
                  </div>
                )}
              </div>
            ) : !hasGoogle ? (
              <div className="space-y-3">
                <p className="text-xs text-secondary leading-relaxed">
                  {lang === 'bn'
                    ? 'এক ক্লিকে Google যুক্ত করুন যাতে পরবর্তী সময়ে Email অথবা Google — যেকোনো পদ্ধতিতে লগইন করতে পারেন।'
                    : 'Connect your Google account for one-tap sign-in alongside your Email & Password.'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleConnectGoogleInOnboarding()}
                  disabled={linkingGoogle}
                  className="btn-secondary w-full py-3 px-4 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                >
                  <GoogleMark className="w-5 h-5" />
                  <span>{linkingGoogle ? '...' : lang === 'bn' ? 'Google অ্যাকাউন্ট যুক্ত করুন' : 'Connect Google Account'}</span>
                </button>
              </div>
            ) : null}

            {authStepError && (
              <div
                className="p-3 rounded-2xl text-xs font-bold app-surface-alt flex items-start gap-2"
                style={{ color: 'var(--status-err)' }}
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.4} />
                <span>{authStepError}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t app-border">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => {
                setAuthStepError(null);
                setStep((s) => s - 1);
              }}
              className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{lang === 'bn' ? 'পিছনে' : 'Back'}</span>
            </button>
          ) : (
            <div />
          )}

          {step < lastStepIndex ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
            >
              <span>{lang === 'bn' ? 'পরবর্তী' : 'Next'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {step === 3 && !hasPassword && newPassword.length === 0 ? null : step === 3 && !hasPassword ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void finishOnboarding(true)}
                  className="btn-secondary px-4 py-2.5 rounded-2xl text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {lang === 'bn' ? 'বাদ দিয়ে প্রবেশ' : 'Skip & Enter'}
                </button>
              ) : null}
              <button
                type="button"
                disabled={saving}
                onClick={() => void finishOnboarding(false)}
                className="btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {step === 3 && !hasPassword && newPassword.length > 0 ? (
                  <KeyRound className="w-4 h-4" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>
                  {saving
                    ? '...'
                    : step === 3 && !hasPassword && newPassword.length > 0
                    ? lang === 'bn'
                      ? 'পাসওয়ার্ড সেট ও প্রবেশ'
                      : 'Set Password & Enter'
                    : lang === 'bn'
                    ? 'পাঠশালায় প্রবেশ করুন'
                    : 'Enter Bongo Pathshala'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
};

