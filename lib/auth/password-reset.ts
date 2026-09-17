// src/lib/auth/password-reset.ts
import crypto from 'crypto';
import { prisma } from '@/lib/prisma'; // NOTE: adjust to match your existing Prisma client singleton export
import { sendPasswordResetEmail } from '@/lib/email';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const RAW_TOKEN_BYTES = 32;

function hashToken(rawToken: string) {
  // We only ever store the hash, never the raw token, so a DB leak alone
  // can't be used to reset accounts.
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Looks up the owner account for `email` and, if one exists, creates a
 * fresh reset token and emails the reset link. Resolves the same way
 * whether or not the account exists, so callers can return an identical
 * response either way (prevents email enumeration).
 */
export async function requestPasswordReset(email: string) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, name: true },
  });

  if (!user) return;

  // Invalidate any previously issued, still-outstanding tokens for this user.
  await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });

  const rawToken = crypto.randomBytes(RAW_TOKEN_BYTES).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await prisma.passwordResetToken.create({
    data: { tokenHash, userId: user.id, expiresAt },
  });

  // NOTE: point this at whichever env var holds your deployed app URL
  // (e.g. NEXT_PUBLIC_APP_URL) if NEXTAUTH_URL isn't it.
  const appUrl = process.env.NEXTAUTH_URL ?? process.env.APP_URL ?? 'http://localhost:3000';
  //const resetUrl = `${appUrl}/reset-password/${rawToken}`;

  await sendPasswordResetEmail(user.email, `${rawToken}`);    
}

/** Returns the token record if `rawToken` is valid and unexpired, else null. */
export async function validateResetToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

  if (!record || record.expiresAt < new Date()) {
    return null;
  }

  return record;
}

/**
 * Verifies the token, writes the new (already-hashed) password, and
 * consumes every outstanding token for that user. Returns false if the
 * token was missing/expired so the route can respond accordingly.
 */
export async function resetPasswordWithToken(rawToken: string, newPasswordHash: string) {
  const record = await validateResetToken(rawToken);
  if (!record) return false;

  await prisma.$transaction([
    // NOTE: rename `password` below if your User model stores the hash
    // under a different column (e.g. `hashedPassword`).
    prisma.user.update({
      where: { id: record.userId },
      data: { password: newPasswordHash },
    }),
    prisma.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
  ]);

  return true;
}