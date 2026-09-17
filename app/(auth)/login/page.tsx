// src/app/(auth)/login/page.tsx

import { LoginForm } from '@/components/auth/LoginForm';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata() {
  return {
    title: 'Login',
  };
}



export default async function LoginPage() {
  const session = await getServerSession(authOptions);
  if(session){
    redirect('/dashboard');
  }

  const t = await getTranslations('auth.login');
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow">
        <div>
          <h2 className="text-center text-3xl font-bold"> {t('title')}</h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            Or{' '}
            <a href="/signup" className="text-blue-600 hover:text-blue-500">
              {t('create_account')}
            </a>
          </p>
        </div>
        <LoginForm />
        <div className="mt-6">
        <div className="text-center">
          <a href="/forgot-password" className="text-blue-600 hover:text-blue-500 text-sm">
            {t('forgot_password')}
          </a>
        </div>
        </div>
      </div>
    </div>
  );
}