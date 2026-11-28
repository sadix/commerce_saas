// src/lib/delivery-pricing.ts

export interface PricedZone {
  price: number;
  freeShippingThreshold: number | null;
}

/** Frais de livraison réels d'une zone pour un sous-total donné. */
export function computeZoneFee(zone: PricedZone, subtotal: number): number {
  if (zone.freeShippingThreshold != null && subtotal >= zone.freeShippingThreshold) {
    return 0;
  }
  return zone.price;
}

/**
 * Montant restant pour atteindre la gratuité.
 * Retourne null si la zone n'a pas de seuil, ou si le seuil est déjà atteint.
 */
export function amountUntilFree(zone: PricedZone, subtotal: number): number | null {
  if (zone.freeShippingThreshold == null) return null;
  const remaining = zone.freeShippingThreshold - subtotal;
  return remaining > 0 ? remaining : null;
}