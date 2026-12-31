export interface ParsedFirestoreErrorInfo {
  error?: string;
  authInfo?: {
    emailVerified?: boolean | null;
  };
}

export function formatFirebaseErrorMessage(
  error: unknown,
  fallbackVerified = true,
  lang: 'bn' | 'en' = 'bn'
): string {
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  const code = (error as { code?: string })?.code || '';

  let innerMessage = rawMessage;
  let emailVerifiedFromInfo: boolean | null | undefined = undefined;

  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as Partial<ParsedFirestoreErrorInfo>;
      if (typeof parsed.error === 'string' && parsed.error) {
        innerMessage = parsed.error;
      }
      if (parsed.authInfo && 'emailVerified' in parsed.authInfo) {
        emailVerifiedFromInfo = parsed.authInfo.emailVerified;
      }
    } catch {
      // Keep original string if JSON parse fails
    }
  }

  const combined = `${code} ${innerMessage}`.toLowerCase();
  const isVerified = emailVerifiedFromInfo ?? fallbackVerified;

  if (combined.includes('quota exceeded') || combined.includes('resource-exhausted')) {
    return lang === 'bn'
      ? 'ডাটাবেসের দৈনিক সীমা পূর্ণ হয়েছে। আগামীকাল পুনরায় চেষ্টা করুন।'
      : 'Daily database quota reached. Please try again tomorrow.';
  }

  if (
    combined.includes('missing or insufficient permissions') ||
    combined.includes('permission_denied') ||
    combined.includes('permission-denied')
  ) {
    if (!isVerified) {
      return lang === 'bn'
        ? 'এই তথ্য সংরক্ষণের আগে আপনার ইমেইল যাচাই করুন (উপরের ব্যানার থেকে যাচাই লিংক পাঠান)।'
        : 'Please verify your email address before saving changes (use the verification banner above).';
    }
    return lang === 'bn'
      ? 'এই তথ্য সংরক্ষণ বা দেখার অনুমতি নেই অথবা সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      : 'Permission denied or session expired. Please refresh or sign in again.';
  }

  if (combined.includes('no document to update') || combined.includes('not-found')) {
    return lang === 'bn'
      ? 'তথ্যটি খুঁজে পাওয়া যায়নি। অনুগ্রহ করে পৃষ্ঠা রিফ্রেশ করে আবার চেষ্টা করুন।'
      : 'Record not found. Please refresh the page and try again.';
  }

  if (
    combined.includes('client is offline') ||
    combined.includes('network-request-failed') ||
    combined.includes('unavailable') ||
    combined.includes('failed to fetch')
  ) {
    return lang === 'bn'
      ? 'ইন্টারনেট সংযোগ দুর্বল বা অফলাইন। নেটওয়ার্ক যাচাই করে আবার চেষ্টা করুন।'
      : 'Network offline or unstable. Please check your connection and retry.';
  }

  if (combined.includes('storage/')) {
    return lang === 'bn'
      ? 'ছবি বা ফাইল আপলোড করা যায়নি। ছোট আকারের JPEG/PNG/WebP ফাইল দিয়ে আবার চেষ্টা করুন।'
      : 'File upload could not be completed. Please try a smaller JPEG, PNG, or WebP file.';
  }

  if (combined.includes('auth/operation-not-allowed')) {
    return lang === 'bn'
      ? 'Firebase Console-এ Email/Password লগইন পদ্ধতি সক্রিয় করা নেই। Authentication → Sign-in method থেকে এটি চালু করুন।'
      : 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication → Sign-in method.';
  }

  if (combined.includes('auth/unauthorized-domain')) {
    return lang === 'bn'
      ? 'এই ডোমেইনে Google পপআপ লগইন অনুমোদিত নয়। নিচের ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন অথবা Firebase Console → Authorized domains-এ localhost যুক্ত করুন।'
      : 'Google popup sign-in is not authorized on this domain. Use Email & Password login or add localhost in Firebase Authorized domains.';
  }

  if (combined.includes('auth/requires-recent-login')) {
    return lang === 'bn'
      ? 'নিরাপত্তার জন্য অনুগ্রহ করে Google বা বর্তমান পাসওয়ার্ড দিয়ে পুনরায় যাচাই করুন।'
      : 'For your security, please re-verify with Google or your current password and try again.';
  }

  if (!innerMessage || innerMessage.trim().startsWith('{')) {
    return lang === 'bn'
      ? 'অনুরোধটি সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      : 'Request could not be completed. Please try again.';
  }

  return innerMessage;
}
