// app/api/cron/pawapay-reconcile/route.ts
// Safety net for lost callbacks and abandoned payment pages.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma'; // NOTE
import { settlePawaPayDeposit } from '@/lib/payments/pawapay/subscription';

export const maxDuration = 60;

export async function GET(req: Request) {
  // Vercel Cron sends `Authorization: Bearer $CRON_SECRET`
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const olderThan = new Date(Date.now() - 2 * 60 * 1000);
  const pending = await prisma.pawaPayPayment.findMany({
    where: { status: { in: ['PENDING', 'PROCESSING'] }, createdAt: { lt: olderThan } },
    orderBy: { createdAt: 'asc' },
    take: 50,
    select: { depositId: true },
  });

  let settled = 0;
  let errors = 0;
  for (const { depositId } of pending) {
    try {
      await settlePawaPayDeposit(depositId);
      settled++;
    } catch (err) {
      errors++;
      console.error('[pawapay] reconcile failed', depositId, err);
    }
  }

  return NextResponse.json({ checked: pending.length, settled, errors });
}