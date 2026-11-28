// app/api/subscriptions/pawapay/return/route.ts
// Customer lands here after the PawaPay payment page. We never trust the redirect itself:
// we re-check the deposit server-side.
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth'; // NOTE
import { prisma } from '@/lib/prisma'; // NOTE
import { settlePawaPayDeposit } from '@/lib/payments/pawapay/subscription';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const depositId = url.searchParams.get('depositId') ?? '';
  const billing = (q: string) => NextResponse.redirect(new URL(`/dashboard/billing?payment=${q}`, url.origin)); // NOTE: your billing page

  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId || !UUID_RE.test(depositId)) return billing('error');

  // Ownership check against session identity
  const owned = await prisma.pawaPayPayment.findFirst({ where: { depositId, subscription: { userId } }, select: { id: true } });
  if (!owned) return billing('error');

  try {
    const payment = await settlePawaPayDeposit(depositId);
    if (payment?.status === 'COMPLETED') return billing('success');
    if (payment?.status === 'FAILED') return billing('failed');
    return billing('pending'); // callback / cron will finish it
  } catch (err) {
    console.error('[pawapay] return verification failed', err);
    return billing('pending');
  }
}