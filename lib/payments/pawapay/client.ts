// lib/payments/pawapay/client.ts
// Thin PawaPay Merchant API v2 client (platform-level credentials, server-only).

const BASE_URL = process.env.PAWAPAY_BASE_URL ?? 'https://api.sandbox.pawapay.io';

export type PawaPayDepositStatus =
  | 'ACCEPTED'
  | 'PROCESSING'
  | 'IN_RECONCILIATION'
  | 'COMPLETED'
  | 'FAILED';

export interface PawaPayDeposit {
  depositId: string;
  status: PawaPayDepositStatus;
  amount: string;
  currency: string;
  country: string;
  payer?: { type: string; accountDetails?: { phoneNumber?: string; provider?: string } };
  providerTransactionId?: string;
  failureReason?: { failureCode: string; failureMessage?: string };
  created: string;
}

export type DepositLookup = { found: false } | { found: true; deposit: PawaPayDeposit };

export class PawaPayError extends Error {
  constructor(message: string, public httpStatus?: number, public body?: unknown) {
    super(message);
    this.name = 'PawaPayError';
  }
}

function authHeaders(): HeadersInit {
  const token = process.env.PAWAPAY_API_TOKEN;
  if (!token) throw new PawaPayError('PAWAPAY_API_TOKEN is not set');
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

/** POST /v2/paymentpage — returns the URL to redirect the customer to. */
export async function createPaymentPage(params: {
  depositId: string;
  returnUrl: string;
  amount: number; // XOF integer
  country?: string; // ISO 3166-1 alpha-3; required when amount is fixed
  reason?: string;
  msisdn?: string; // optional: lock the wallet number
}): Promise<string> {
  const res = await fetch(`${BASE_URL}/v2/paymentpage`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      depositId: params.depositId,
      returnUrl: params.returnUrl,
      amountDetails: {
        amount: String(params.amount),
        currency: "XOF"
      },
      country: params.country ?? 'SEN',
      ...(params.reason && { reason: params.reason }),
      ...(params.msisdn && { msisdn: params.msisdn }),
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.redirectUrl) {
    console.error('[pawapay] createPaymentPage failed', res.status, body);
    throw new PawaPayError('Failed to create PawaPay payment page', res.status, body);
  }
  return body.redirectUrl as string;
}

/** GET /v2/deposits/{depositId} — the authoritative source of truth for a payment. */
export async function getDeposit(depositId: string): Promise<DepositLookup> {
  const res = await fetch(`${BASE_URL}/v2/deposits/${depositId}`, {
    headers: authHeaders(),
    signal: AbortSignal.timeout(15_000),
  });

  const body = await res.json().catch(() => null);
  if (!res.ok) throw new PawaPayError('Failed to check PawaPay deposit', res.status, body);

  if (body?.status === 'FOUND' && body.data) return { found: true, deposit: body.data };
  if (body?.status === 'NOT_FOUND') return { found: false };
  throw new PawaPayError('Unexpected PawaPay deposit response', res.status, body);
}