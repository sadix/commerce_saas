// lib/payments/pawapay/subscription.ts
import { randomUUID } from 'crypto';
import type { Prisma } from '@prisma/client'; // NOTE: adjust if your Prisma 7 client uses a custom output path
import { PlanTier } from '@prisma/client';
import { prisma } from '@/lib/prisma'; // NOTE: adjust to your prisma client export
import { createPaymentPage, getDeposit, PawaPayError } from './client';

// ---------------------------------------------------------------------------
// NOTE: replace with your real plan config (same source Senepay checkout uses).
// Prices are decided SERVER-SIDE — never trust an amount from the client.
// ---------------------------------------------------------------------------
const PLAN_PRICES_XOF: Partial<Record<PlanTier, number>> = {
  [PlanTier.STARTER]: process.env.STARTER_PLAN_PRICE ? parseInt(process.env.STARTER_PLAN_PRICE) : 4900,
  [PlanTier.PRO]: process.env.PRO_PLAN_PRICE ? parseInt(process.env.PRO_PLAN_PRICE) : 9900,
  [PlanTier.BUSINESS]: process.env.BUSINESS_PLAN_PRICE ? parseInt(process.env.BUSINESS_PLAN_PRICE) : 19900,
};
export const PAWAPAY_PLANS = Object.keys(PLAN_PRICES_XOF) as PlanTier[];
export const PAWAPAY_PERIODS = [1, 3, 12] as const; // months
// NOTE: apply your own discount for longer periods here if you have one
function priceFor(plan: PlanTier, periodMonths: number): number {
  return (PLAN_PRICES_XOF[plan] as number) * periodMonths;
}

function addMonths(from: Date, months: number): Date {
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  return d;
}

/**
 * Applies a successful PawaPay payment to the user's Subscription.
 * Runs inside the settlement transaction, so activation + payment status are atomic.
 * Mirrors what the SenePay success path does: new period, reset reminder flag.
 */
async function activateSubscription(
  tx: Prisma.TransactionClient,
  args: { subscriptionId: string; plan: PlanTier; periodMonths: number; depositId: string; phone?: string },
) {
  const sub = await tx.subscription.findUniqueOrThrow({ where: { id: args.subscriptionId } });
  const now = new Date();
  // Renewing the same plan early extends from the current end; otherwise start now.
  const base =
    sub.plan === args.plan && sub.status === 'ACTIVE' && sub.currentPeriodEnd && sub.currentPeriodEnd > now
      ? sub.currentPeriodEnd
      : now;

  await tx.subscription.update({
    where: { id: sub.id },
    data: {
      plan: args.plan,
      status: 'ACTIVE',
      provider: 'PAWAPAY',
      currentPeriodEnd: addMonths(base, args.periodMonths),
      cancelAtPeriodEnd: false,
      renewalReminderSentAt: null,
      pawapayLastDepositId: args.depositId,
      ...(args.phone && { pawapayPhone: args.phone }),
      // NOTE: trialEndsAt is left untouched — confirm your trial lockout logic
      // ignores it once plan != FREE / provider is set (same as for SenePay).
      // NOTE: if the user is currently on STRIPE, switching provider here leaves their
      // Stripe subscription running — decide whether to block this or cancel it first.
    },
  });
}

const SESSION_TTL_MS = 15 * 60 * 1000; // payment page session lifetime
const EXPIRY_GRACE_MS = 5 * 60 * 1000;

export async function startPawaPayCheckout(params: {
  userId: string;
  plan: string;
  periodMonths: number;
}): Promise<{ redirectUrl: string; depositId: string }> {
  const { userId, periodMonths } = params;
  const plan = params.plan as PlanTier;
  if (!PAWAPAY_PLANS.includes(plan)) throw new Error('Invalid plan');
  if (!(PAWAPAY_PERIODS as readonly number[]).includes(periodMonths)) throw new Error('Invalid period');

  const amount = priceFor(plan, periodMonths);
  const depositId = randomUUID();

  // Store BEFORE calling PawaPay so we can always reconcile.
  // NOTE: assumes every user already has a Subscription row (created at signup with the trial).
  const subscription = await prisma.subscription.findUnique({ where: { userId }, select: { id: true } });
  if (!subscription) throw new Error('Subscription not found');

  await prisma.$transaction([
    prisma.pawaPayPayment.create({
      data: { depositId, subscriptionId: subscription.id, plan, periodMonths, amount, currency: 'XOF' },
    }),
    prisma.subscription.update({ where: { id: subscription.id }, data: { pawapayLastDepositId: depositId } }),
  ]);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL; // NOTE: e.g. https://baobuy.site
  if (!appUrl) throw new Error('NEXT_PUBLIC_APP_URL is not set');

  try {
    const redirectUrl = await createPaymentPage({
      depositId,
      amount,
      country: 'SEN',
      returnUrl: `${appUrl}/api/subscriptions/pawapay/return?depositId=${depositId}`,
      reason: `BaoBuy ${plan}`, // shown to the customer on the payment page
    });
    return { redirectUrl, depositId };
  } catch (err) {
    // The customer never got a redirect URL, so this payment can't exist at PawaPay.
    await prisma.pawaPayPayment.update({
      where: { depositId },
      data: { status: 'FAILED', failureCode: 'INIT_FAILED', failureMessage: String(err).slice(0, 500) },
    });
    throw err;
  }
}

/**
 * Re-fetches the authoritative status from PawaPay and applies it idempotently.
 * Called from the callback, the return URL and the reconciliation cron —
 * safe to call any number of times, concurrently.
 */
export async function settlePawaPayDeposit(depositId: string) {
  const payment = await prisma.pawaPayPayment.findUnique({ where: { depositId } });
  if (!payment) return null;
  if (payment.status === 'COMPLETED' || payment.status === 'FAILED') return payment;

  const lookup = await getDeposit(depositId);

  // Abandoned page / never initiated: NOT_FOUND is only final after the session expired.
  if (!lookup.found) {
    const age = Date.now() - payment.createdAt.getTime();
    if (age > SESSION_TTL_MS + EXPIRY_GRACE_MS) {
      await prisma.pawaPayPayment.updateMany({
        where: { id: payment.id, status: 'PENDING' },
        data: { status: 'FAILED', pawapayStatus: 'NOT_FOUND', failureCode: 'EXPIRED', failureMessage: 'Payment page abandoned or expired' },
      });
    }
    return prisma.pawaPayPayment.findUnique({ where: { depositId } });
  }

  const { deposit } = lookup;
  const provider = deposit.payer?.accountDetails?.provider;

  switch (deposit.status) {
    case 'COMPLETED': {
      // Defensive: amount/currency must match what WE decided.
      if (Number(deposit.amount) !== payment.amount || deposit.currency !== payment.currency) {
        await prisma.pawaPayPayment.updateMany({
          where: { id: payment.id, status: { in: ['PENDING', 'PROCESSING'] } },
          data: { status: 'NEEDS_ATTENTION', pawapayStatus: deposit.status, failureCode: 'AMOUNT_MISMATCH', failureMessage: `Got ${deposit.amount} ${deposit.currency}` },
        });
        break;
      }
      await prisma.$transaction(async (tx) => {
        // Claim: only the call that flips the row activates the subscription.
        const claimed = await tx.pawaPayPayment.updateMany({
          where: { id: payment.id, status: { in: ['PENDING', 'PROCESSING', 'NEEDS_ATTENTION'] } },
          data: {
            status: 'COMPLETED',
            pawapayStatus: deposit.status,
            provider,
            providerTransactionId: deposit.providerTransactionId,
            completedAt: new Date(),
          },
        });
        if (claimed.count === 1) {
          await activateSubscription(tx, {
            subscriptionId: payment.subscriptionId,
            plan: payment.plan,
            periodMonths: payment.periodMonths,
            depositId: payment.depositId,
            phone: deposit.payer?.accountDetails?.phoneNumber,
          });
        }
      });
      break;
    }
    case 'FAILED':
      await prisma.pawaPayPayment.updateMany({
        where: { id: payment.id, status: { in: ['PENDING', 'PROCESSING'] } },
        data: {
          status: 'FAILED',
          pawapayStatus: deposit.status,
          provider,
          failureCode: deposit.failureReason?.failureCode,
          failureMessage: deposit.failureReason?.failureMessage,
        },
      });
      break;
    case 'ACCEPTED':
    case 'PROCESSING':
    case 'IN_RECONCILIATION':
      // Not final. IN_RECONCILIATION needs no action — PawaPay resolves it automatically.
      await prisma.pawaPayPayment.updateMany({
        where: { id: payment.id, status: { in: ['PENDING', 'PROCESSING'] } },
        data: { status: 'PROCESSING', pawapayStatus: deposit.status, provider },
      });
      break;
    default:
      await prisma.pawaPayPayment.updateMany({
        where: { id: payment.id, status: { in: ['PENDING', 'PROCESSING'] } },
        data: { status: 'NEEDS_ATTENTION', pawapayStatus: String(deposit.status) },
      });
  }

  return prisma.pawaPayPayment.findUnique({ where: { depositId } });
}

export { PawaPayError };