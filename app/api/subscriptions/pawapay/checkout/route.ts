// app/api/subscriptions/pawapay/checkout/route.ts
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth'; // NOTE: adjust to your NextAuth config export
import { startPawaPayCheckout } from '@/lib/payments/pawapay/subscription';

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  // NOTE: adjust to however your session exposes the owner id
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const plan = typeof body?.plan === 'string' ? body.plan : '';
  const periodMonths = Number(body?.periodMonths ?? 1);

  try {
    // userId comes from the session only — never from the request body
    const { redirectUrl } = await startPawaPayCheckout({ userId, plan, periodMonths });
    return NextResponse.json({ redirectUrl });
  } catch (err) {
    console.error('[pawapay] checkout failed', err);
    const msg = err instanceof Error && /Invalid (plan|period)/.test(err.message) ? err.message : 'Unable to start payment';
    return NextResponse.json({ error: msg }, { status: msg === 'Unable to start payment' ? 502 : 400 });
  }
}