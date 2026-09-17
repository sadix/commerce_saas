// src/app/(auth)/signup/page.tsx

import { SignupForm } from '@/components/auth/SignupForm';
import {getTranslations} from 'next-intl/server';

export default async function SignupPage() {
  const t = await getTranslations('auth.signup');
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow">
        <div>
          <h2 className="text-center text-3xl font-bold">{t('title')}</h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            {t('already_have_account')}{' '}
            <a href="/login" className="text-blue-600 hover:text-blue-500">
              {t('sign_in')}
            </a>
          </p>
        </div>
        <SignupForm />
      </div>
    </div>
  );
}