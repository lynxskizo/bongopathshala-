import React, { useEffect, useState } from 'react';
import {
  BellRing,
  BookOpenCheck,
  Bot,
  FileCheck2,
  Globe,
  Link2,
  Moon,
  ShieldCheck,
  Sun,
  TvMinimalPlay,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { BrandWordmark } from './BrandWordmark';
import { GoogleMark } from './GoogleMark';
import { PWAInstallButton } from './PWAInstallButton';
import { isNativeAndroidApp } from '../utils/nativeBridge';
import { ThemeId } from '../types';

export const AuthGateView: React.FC = () => {
  const {
    lang,
    setLang,
    themeId,
    setThemeId,
    colorMode,
    toggleColorMode,
    t,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    sendResetEmail,
    authError,
    clearAuthError,
    pendingGoogleLinkEmail,
    clearPendingGoogleLink,
  } = useApp();

  const isNative = isNativeAndroidApp();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (pendingGoogleLinkEmail) {
      setEmail(pendingGoogleLinkEmail);
      setMode('login');
    }
  }, [pendingGoogleLinkEmail]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        if (!fullName.trim()) {
          throw new Error(lang === 'bn' ? 'আপনার পূর্ণ নাম লিখুন।' : 'Please enter your full name.');
        }
        await registerWithEmail(fullName, email, password);
      } else {
        await sendResetEmail(email);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    clearAuthError();
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const themes: { id: ThemeId; label: string }[] = [
    { id: 'bw', label: t.themes.bw },
    { id: 'ocean', label: t.themes.ocean },
    { id: 'orange', label: t.themes.orange },
    { id: 'green-red', label: t.themes['green-red'] },
  ];

  const highlights = [
    {
      icon: Bot,
      title: lang === 'bn' ? 'দ্রুত স্ট্রিমিং এআই টিউটর' : 'Fast Streaming AI Tutor',
      desc: lang === 'bn' ? 'তাৎক্ষণিক বাংলা/ইংরেজি উত্তর, ভয়েস, ছবি ও PDF সমাধান।' : 'Instant answers with voice, image & PDF solving.',
    },
    {
      icon: FileCheck2,
      title: lang === 'bn' ? 'কাস্টম পরীক্ষা ও নেগেটিভ মার্কিং' : 'Custom Exam Builder',
      desc: lang === 'bn' ? 'নিজের মতো বিষয়, সময়, কঠিন্য ও মার্কিং সেট করুন।' : 'Pick class, subjects, timer, difficulty & negative marks.',
    },
    {
      icon: TvMinimalPlay,
      title: lang === 'bn' ? 'BD YouTube ভিডিও ক্লাস' : 'BD YouTube Video Hub',
      desc: lang === 'bn' ? 'অ্যাপের ভেতরেই বাংলাদেশের সেরা ক্লাস দেখুন।' : 'Stream Bangladesh education classes right inside the app.',
    },
    {
      icon: BellRing,
      title: lang === 'bn' ? 'সরকারি নোটিশ বোর্ড' : 'Official Notice Board',
      desc: lang === 'bn' ? 'NCTB, DSHE ও শিক্ষা বোর্ডের সর্বশেষ তথ্য।' : 'Direct updates from NCTB, DSHE, and Education Boards.',
    },
  ];

  const errorText = localError || authError;

  return (
    <div
      className="min-h-screen flex flex-col px-3 sm:px-5 gap-4 sm:gap-5 overflow-x-clip"
      style={{
        background: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
        paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))',
      }}
    >
      {/* Detached floating top header (fits cleanly on 360px phones) */}
      <header className="glass-surface max-w-6xl w-full mx-auto rounded-3xl px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0 shrink">
          <div className="sm:hidden">
            <BrandWordmark compact />
          </div>
          <div className="hidden sm:block">
            <BrandWordmark />
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            className="btn-secondary inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Toggle language"
          >
            <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2.4} />
            <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
          </button>
          <button
            type="button"
            onClick={toggleColorMode}
            className="btn-secondary p-2 sm:p-2.5 rounded-2xl cursor-pointer shrink-0"
            aria-label="Toggle light/dark mode"
          >
            {colorMode === 'dark' ? <Sun className="w-4 h-4" strokeWidth={2.4} /> : <Moon className="w-4 h-4" strokeWidth={2.4} />}
          </button>
        </div>
      </header>

      {/* Native Android app shows direct sign-in screen above the fold; web keeps full landing split */}
      <main
        className={`flex-1 w-full mx-auto ${
          isNative
            ? 'max-w-md flex flex-col justify-center gap-4 py-1'
            : 'max-w-6xl grid lg:grid-cols-12 gap-6 items-stretch py-2 md:py-6'
        }`}
      >
        {isNative ? (
          <div className="text-center space-y-1.5">
            <img
              src="/pwa-192x192.png"
              alt="বঙ্গ পাঠশালা"
              className="w-12 h-12 mx-auto rounded-2xl object-cover shadow-lg ring-1 ring-black/10 dark:ring-white/15"
            />
            <div className="space-y-0.5">
              <h1 className="text-lg font-bold text-primary tracking-tight">{t.brandBn}</h1>
              <p className="text-[11px] font-medium text-muted">{t.tagline}</p>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div className="app-surface rounded-3xl p-6 md:p-9 space-y-5">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: 'var(--accent)', color: 'var(--accent-fg)', boxShadow: 'var(--btn-shadow-primary)' }}>
                <BookOpenCheck className="w-7 h-7" strokeWidth={2.4} />
              </div>
              <div className="space-y-3">
                <p className="text-xs font-bold text-muted">
                  {t.brandBn} · {t.tagline}
                </p>
                <h1
                  className="font-bold tracking-tight text-primary"
                  style={{ fontSize: 'clamp(1.85rem, 3.6vw, 3rem)', lineHeight: 1.15, textWrap: 'balance' }}
                >
                  {t.auth.heroTitle}
                </h1>
                <p className="text-sm md:text-base text-secondary max-w-xl leading-relaxed">
                  {t.auth.heroSubtitle}
                </p>
              </div>
              <div className="pt-2">
                <PWAInstallButton />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {highlights.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="app-surface rounded-3xl p-5 flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl app-surface-alt flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-primary" strokeWidth={2.3} />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-sm font-bold text-primary">{item.title}</h2>
                      <p className="text-xs text-muted leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Bold auth card */}
        <div className={isNative ? 'w-full' : 'lg:col-span-5 flex flex-col justify-center'}>
          <div className={`app-surface rounded-3xl ${isNative ? 'p-4 sm:p-6 space-y-3.5' : 'p-5 sm:p-6 md:p-8 space-y-4 sm:space-y-5'}`}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-primary">
                  {mode === 'login' ? t.auth.loginTab : mode === 'register' ? t.auth.registerTab : t.auth.resetTab}
                </h2>
                <p className="text-xs text-muted mt-0.5">{t.brandBn} · {t.brandEn}</p>
              </div>
              <ShieldCheck className="w-6 h-6 text-muted shrink-0" strokeWidth={2.2} />
            </div>

            <button
              type="button"
              onClick={() => void handleGoogle()}
              disabled={busy}
              className="btn-primary w-full py-3.5 px-5 rounded-2xl text-sm flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              <span className="w-6 h-6 rounded-lg bg-white flex items-center justify-center shrink-0">
                <GoogleMark className="w-4 h-4" />
              </span>
              <span>{t.auth.continueGoogle}</span>
            </button>

            <p className="text-[11px] font-semibold text-muted text-center -mt-2">
              {lang === 'bn'
                ? 'প্রথমবার Google দিয়ে নিবন্ধন করলে চাইলে একটি পাসওয়ার্ড সেট করে দুটি পদ্ধতিই যুক্ত রাখতে পারবেন।'
                : 'First-time Google sign-ups can set a password right away to connect both Google & Email.'}
            </p>

            {pendingGoogleLinkEmail && (
              <div className="p-3.5 rounded-2xl app-surface-alt border app-border space-y-1">
                <p className="text-xs font-extrabold text-primary inline-flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                  <span>{lang === 'bn' ? 'Google স্বয়ংক্রিয়ভাবে যুক্ত করুন' : 'Auto-Connect Google'}</span>
                </p>
                <p className="text-xs text-secondary leading-relaxed">
                  {lang === 'bn'
                    ? `${pendingGoogleLinkEmail} ইমেইলে আগেই পাসওয়ার্ড অ্যাকাউন্ট আছে। নিচে পাসওয়ার্ড দিয়ে লগইন করলেই Google যুক্ত হয়ে যাবে।`
                    : `${pendingGoogleLinkEmail} already uses a password. Enter your password below to sign in and connect Google automatically.`}
                </p>
                <button
                  type="button"
                  onClick={clearPendingGoogleLink}
                  className="text-[11px] font-bold text-muted underline cursor-pointer"
                >
                  {t.cancel}
                </button>
              </div>
            )}

            {!isNative && (
              <div className="flex items-center gap-3 text-xs font-semibold text-muted">
                <div className="flex-1 h-px" style={{ background: 'var(--border-subtle)' }} />
                <span>{lang === 'bn' ? 'অথবা ইমেইল' : 'or email'}</span>
                <div className="flex-1 h-px" style={{ background: 'var(--border-subtle)' }} />
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl app-surface-alt">
              {(['login', 'register', 'reset'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                    mode === tab ? 'app-surface text-primary' : 'text-muted hover:text-primary'
                  }`}
                >
                  {tab === 'login' ? t.auth.loginTab : tab === 'register' ? t.auth.registerTab : t.auth.resetTab}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-secondary mb-1.5">{t.auth.fullName}</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: রাফি আহমেদ' : 'e.g. Rafi Ahmed'}
                    className="app-input w-full px-4 py-3 rounded-2xl text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-secondary mb-1.5">{t.auth.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="app-input w-full px-4 py-3 rounded-2xl text-sm"
                />
              </div>

              {mode !== 'reset' && (
                <div>
                  <label className="block text-xs font-bold text-secondary mb-1.5">{t.auth.password}</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="app-input w-full px-4 py-3 rounded-2xl text-sm"
                  />
                </div>
              )}

              {errorText && (
                <div className="p-3.5 rounded-2xl text-xs font-bold app-surface-alt" style={{ color: 'var(--status-err)' }}>
                  {errorText}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className={`${isNative ? 'btn-primary' : 'btn-secondary'} w-full py-3 px-5 rounded-2xl text-sm cursor-pointer disabled:opacity-60`}
              >
                {busy
                  ? t.loading
                  : mode === 'login'
                  ? t.auth.submitLogin
                  : mode === 'register'
                  ? t.auth.submitRegister
                  : t.auth.submitReset}
              </button>
            </form>

            <p className="text-xs text-muted leading-relaxed">{t.auth.authHint}</p>

            <div className="pt-4 border-t app-border space-y-2.5">
              <p className="text-xs font-bold text-muted">{lang === 'bn' ? 'রঙের থিম' : 'Color Theme'}</p>
              <div className="flex flex-wrap gap-2">
                {themes.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setThemeId(th.id)}
                    className={`px-3.5 py-2 rounded-2xl text-xs cursor-pointer ${
                      themeId === th.id ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
