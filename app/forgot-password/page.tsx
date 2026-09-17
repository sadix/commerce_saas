// src/app/forgot-password/page.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'sent' | 'error'>('idle');

  const t = useTranslations('auth.forgot_password');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('loading');

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      if (!res.ok) {
        throw new Error('Request failed');
        setStatus('error');
      }
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  };

  if (status === 'sent') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow">
        <h1 className="text-xl font-semibold">{t('check_email')}</h1>
        <p className="text-gray-600 text-sm">
          If an account exists for <strong>{email}</strong>, we&apos;ve sent a link to reset your password.
          
        </p>
        {/* NOTE: point this at your actual login route */}
        <Link href="/login" className="text-blue-600 text-sm hover:underline">
           {t('back_to_login')}
        </Link>
      </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow">
      <h1 className="text-xl font-semibold mb-2">{t('forgot_password')}</h1>
      <p className="text-gray-600 text-sm mb-6">
        {t('enter_email')}
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-3 py-2 border rounded"
        />

        {status === 'error' && (
          <p className="text-sm text-red-600"> {t('error')}</p>
        )}

        <button
          type="submit"
          disabled={status === 'loading'}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {status === 'loading' ? t('sending') : t('send_reset_link')}
        </button>
      </form>
      </div>
    </div>
  );
}