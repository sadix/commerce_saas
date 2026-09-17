// src/app/api/auth/reset-password/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs'; // NOTE: swap for your existing hashing lib/version if it differs
import { validateResetToken, resetPasswordWithToken } from '@/lib/auth/password-reset';

const schema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

/** Lets the reset-password page check a token before rendering the form. */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token');

  if (!token) {
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  const record = await validateResetToken(token);
  return NextResponse.json({ valid: !!record });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid request.' },
      { status: 400 }
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const success = await resetPasswordWithToken(parsed.data.token, passwordHash);

  if (!success) {
    return NextResponse.json(
      { error: 'This reset link is invalid or has expired. Please request a new one.' },
      { status: 400 }
    );
  }

  return NextResponse.json({ message: 'Password updated successfully.' });
}