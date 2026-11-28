// src/components/storefront/DeliveryZoneSelector.tsx
'use client';

import { useEffect, useState } from 'react';
import { computeZoneFee, amountUntilFree } from '@/lib/delivery-pricing';

export interface CheckoutZone {
  id: string;
  name: string;
  description: string | null;
  price: number;
  freeShippingThreshold: number | null;
}

interface Props {
  shopId: string;
  subtotal: number;
  selectedZoneId: string | null;
  onSelect: (zone: CheckoutZone | null) => void;
  /** Permet au parent de bloquer le paiement tant qu'aucune zone n'est choisie */
  onZonesLoaded?: (hasZones: boolean) => void;
}

// NOTE: remplace par ton helper de formatage de devise
const formatPrice = (n: number) => `${new Intl.NumberFormat('fr-FR').format(n)} FCFA`;

export function DeliveryZoneSelector({
  shopId,
  subtotal,
  selectedZoneId,
  onSelect,
  onZonesLoaded,
}: Props) {
  const [zones, setZones] = useState<CheckoutZone[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/shops/${shopId}/delivery-zones`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: CheckoutZone[]) => {
        if (cancelled) return;
        setZones(data);
        onZonesLoaded?.(data.length > 0);
      })
      .catch(() => {
        if (!cancelled) setZones([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopId]);

  if (zones === null) return <p className="text-sm text-gray-500">Chargement…</p>;
  if (zones.length === 0) return null; // pas de zones configurées : pas de frais

  const selected = zones.find((z) => z.id === selectedZoneId) ?? null;
  const selectedFee = selected ? computeZoneFee(selected, subtotal) : 0;
  const total = subtotal + selectedFee;

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Zone de livraison</h3>

      <div className="space-y-2">
        {zones.map((zone) => {
          const fee = computeZoneFee(zone, subtotal);
          const isFree = fee === 0;
          const hadCost = zone.price > 0;
          const remaining = amountUntilFree(zone, subtotal);

          return (
            <label
              key={zone.id}
              className={`flex items-center justify-between border rounded-lg p-3 cursor-pointer ${
                zone.id === selectedZoneId ? 'border-blue-600 bg-blue-50' : 'hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="deliveryZone"
                  checked={zone.id === selectedZoneId}
                  onChange={() => onSelect(zone)}
                />
                <div>
                  <p className="font-medium">{zone.name}</p>
                  {zone.description && (
                    <p className="text-sm text-gray-600">{zone.description}</p>
                  )}
                  {remaining !== null && hadCost && (
                    <p className="text-xs text-green-700 mt-0.5">
                      Plus que {formatPrice(remaining)} pour la livraison gratuite
                    </p>
                  )}
                </div>
              </div>

              <div className="text-right">
                {isFree && hadCost && (
                  <span className="block text-xs text-gray-400 line-through">
                    {formatPrice(zone.price)}
                  </span>
                )}
                <span className={`font-medium ${isFree ? 'text-green-700' : ''}`}>
                  {isFree ? 'Gratuit' : formatPrice(fee)}
                </span>
              </div>
            </label>
          );
        })}
      </div>

      <div className="border-t pt-3 space-y-1 text-sm">
        <div className="flex justify-between">
          <span>Sous-total</span>
          <span>{formatPrice(subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>Livraison</span>
          <span>{selected ? (selectedFee === 0 ? 'Gratuit' : formatPrice(selectedFee)) : '—'}</span>
        </div>
        <div className="flex justify-between font-semibold text-base">
          <span>Total</span>
          <span>{formatPrice(total)}</span>
        </div>
      </div>
    </div>
  );
}