import React from 'react';
import { formatFirebaseError } from '../services/firebase';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error.message);
  }

  render() {
    if (this.state.hasError) {
      const friendly = formatFirebaseError(new Error(this.state.message), 'bn');
      return (
        <div className="min-h-screen flex items-center justify-center p-6" style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}>
          <div className="app-surface rounded-2xl max-w-md w-full p-8 text-center">
            <h1 className="text-xl font-bold mb-2">বঙ্গ পাঠশালা — ত্রুটি</h1>
            <p className="text-sm text-secondary mb-6">{friendly}</p>
            <button
              onClick={() => window.location.reload()}
              className="btn-primary px-5 py-2.5 rounded-lg text-sm font-medium cursor-pointer"
            >
              পৃষ্ঠা রিলোড করুন · Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
