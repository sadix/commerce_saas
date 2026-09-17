// src/app/api/auth/forgot-password/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requestPasswordReset } from '@/lib/auth/password-reset';

const schema = z.object({
  email: z.string().email(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: 'A valid email is required.' }, { status: 400 });
  }

  try {
    await requestPasswordReset(parsed.data.email);
  } catch (error) {
    // Log but don't let a send/DB failure change the response shape below -
    // that would leak whether the email matched an account.
    console.error('[forgot-password] failed to process reset request:', error);
  }

  // Always return the same generic response, whether or not the email
  // matched an account, so this endpoint can't be used to enumerate users.
  return NextResponse.json({
    message: 'If an account exists for that email, a reset link has been sent.',
  });
}