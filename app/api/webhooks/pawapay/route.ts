// app/api/webhooks/pawapay/route.ts
// Configure in PawaPay Dashboard → System configuration → Callback URLs:
//   https://baobuy.site/api/webhooks/pawapay   (deposit callbacks)
// NOTE: exclude this path from any auth/middleware gating.
//
// Same pattern as the Orange Money handler: the posted payload is only used to learn
// WHICH deposit changed. The status is always re-fetched from PawaPay with our server-held
// token, so a forged callback can't activate anything.
import { NextResponse } from 'next/server';
import { settlePawaPayDeposit } from '@/lib/payments/pawapay/subscription';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const depositId = body?.depositId;

  // Malformed / not ours: return 200 so PawaPay doesn't retry for 25 minutes.
  if (typeof depositId !== 'string' || !UUID_RE.test(depositId)) {
    return NextResponse.json({ received: true });
  }

  try {
    await settlePawaPayDeposit(depositId); // idempotent; unknown deposits are ignored
    return NextResponse.json({ received: true });
  } catch (err) {
    // Transient failure (PawaPay/DB): non-200 makes PawaPay retry (8 attempts / ~25 min).
    console.error('[pawapay] callback processing failed', err);
    return NextResponse.json({ error: 'retry' }, { status: 500 });
  }
}