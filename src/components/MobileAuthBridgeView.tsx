import React, { useMemo, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../services/firebase';
import { GoogleMark } from './GoogleMark';

const STATE_RE = /^[A-Za-z0-9_-]{16,128}$/;
const CHALLENGE_RE = /^[A-Za-z0-9_-]{32,128}$/;

function buildCallbackUrl(params: Record<string, string>): string {
  const qs = new URLSearchParams(params).toString();
  return `bongopathshala://auth-callback?${qs}`;
}

export const MobileAuthBridgeView: React.FC = () => {
  const { state, challenge, valid } = useMemo(() => {
    const sp = new URLSearchParams(window.location.search);
    const s = sp.get('state') || '';
    const c = sp.get('challenge') || '';
    return {
      state: s,
      challenge: c,
      valid: STATE_RE.test(s) && CHALLENGE_RE.test(c),
    };
  }, []);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returnUrl, setReturnUrl] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const idToken = oauthCred?.idToken || undefined;
      const accessToken = oauthCred?.accessToken || undefined;
      if (!idToken && !accessToken) {
        throw new Error('Google টোকেন পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }

      const res = await fetch('/api/auth/mobile-handoff', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BongoPathshalaAuth',
        },
        body: JSON.stringify({
          idToken,
          accessToken,
          state,
          challenge,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
      if (!res.ok || !data.code) {
        throw new Error(data.error || 'সার্ভারে সাইন-ইন সম্পন্ন করা যায়নি।');
      }

      const target = buildCallbackUrl({ code: data.code, state });
      setReturnUrl(target);
      window.location.href = target;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('লগইন বাতিল হয়েছে। আবার চেষ্টা করুন।');
      } else if (code === 'auth/popup-blocked') {
        setError('ব্রাউজার পপআপ ব্লক করেছে। অনুগ্রহ করে আবার বাটনে ক্লিক করুন।');
      } else {
        setError(err instanceof Error ? err.message : 'Google সাইন-ইন ব্যর্থ হয়েছে।');
      }
    } finally {
      setBusy(false);
    }
  };

  const cancelUrl = valid ? buildCallbackUrl({ error: 'cancelled', state }) : null;

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <div className="app-surface w-full max-w-sm rounded-3xl p-6 space-y-5 text-center">
        <div className="space-y-2">
          <img
            src="/pwa-192x192.png"
            alt="বঙ্গ পাঠশালা"
            className="w-14 h-14 mx-auto rounded-2xl object-cover shadow-lg ring-1 ring-black/10 dark:ring-white/15"
          />
          <h1 className="text-xl font-bold text-primary">বঙ্গ পাঠশালা</h1>
          <p className="text-xs text-muted leading-relaxed">
            অ্যান্ড্রয়েড অ্যাপে নিরাপদভাবে Google সাইন-ইন সম্পন্ন করুন
          </p>
        </div>

        {!valid ? (
          <div className="glass-surface rounded-2xl p-4 text-xs text-secondary space-y-2">
            <ShieldCheck className="w-6 h-6 mx-auto text-muted" />
            <p className="font-bold text-primary">অবৈধ বা মেয়াদোত্তীর্ণ লগইন লিংক</p>
            <p>দয়া করে বঙ্গ পাঠশালা অ্যাপে ফিরে গিয়ে আবার &ldquo;Google দিয়ে চালিয়ে যান&rdquo; বাটনে ট্যাপ করুন।</p>
          </div>
        ) : returnUrl ? (
          <div className="space-y-3.5">
            <div className="glass-surface rounded-2xl p-4 space-y-2">
              <CheckCircle2 className="w-8 h-8 mx-auto" style={{ color: 'var(--status-ok)' }} />
              <p className="text-sm font-bold text-primary">সাইন-ইন সফল হয়েছে!</p>
              <p className="text-xs text-muted">
                অ্যাপ স্বয়ংক্রিয়ভাবে না খুললে নিচের বাটনে ট্যাপ করুন।
              </p>
            </div>
            <a
              href={returnUrl}
              className="btn-primary w-full py-3.5 px-5 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              অ্যাপে ফিরে যান
            </a>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              disabled={busy}
              className="btn-primary w-full py-3.5 px-5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <span className="w-6 h-6 rounded-lg bg-white flex items-center justify-center shrink-0">
                  <GoogleMark className="w-4 h-4" />
                </span>
              )}
              <span>{busy ? 'অপেক্ষা করুন...' : 'Google দিয়ে চালিয়ে যান'}</span>
            </button>

            {error && (
              <div
                className="rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-left"
                style={{
                  background: 'var(--surface-alt)',
                  border: '1px solid var(--status-err)',
                  color: 'var(--status-err)',
                }}
              >
                {error}
              </div>
            )}

            {cancelUrl && (
              <a
                href={cancelUrl}
                className="btn-secondary w-full py-2.5 px-4 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>বাতিল করে অ্যাপে ফিরুন</span>
              </a>
            )}
          </div>
        )}

        <p className="text-[11px] text-muted flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>একবার ব্যবহারযোগ্য এনক্রিপ্টেড ভেরিফিকেশন কোড</span>
        </p>
      </div>
    </div>
  );
};
