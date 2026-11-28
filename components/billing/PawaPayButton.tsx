// components/billing/PawaPayButton.tsx
'use client';

import { useState } from 'react';

export function PawaPayButton({ plan, periodMonths = 1 }: { plan: string; periodMonths?: number }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/subscriptions/pawapay/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, periodMonths }),
      });
      const data = await res.json();
      if (!res.ok || !data.redirectUrl) throw new Error(data.error ?? 'Payment failed');
      window.location.href = data.redirectUrl;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment failed');
      setLoading(false);
    }
  };

  return (
    <div>
      <button onClick={pay} disabled={loading} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
        {loading ? 'Redirection…' : 'Payer avec Wave / Orange Money / Free Money'}
      </button>
      {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
    </div>
  );
}