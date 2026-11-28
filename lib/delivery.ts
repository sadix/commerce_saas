// src/lib/delivery.ts
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth'; // NOTE: ajuste l'import de ta config NextAuth
import { prisma } from '@/lib/prisma';     // NOTE: ajuste l'import de ton client Prisma
import { computeZoneFee } from '@/lib/delivery-pricing';

export class DeliveryZoneError extends Error {}

export const MAX_ZONES_PER_SHOP = 50;

/** Vérifie que l'utilisateur connecté possède la boutique. Retourne le shop ou null. */
export async function getOwnedShop(shopId: string) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id; // NOTE: adapte à ta session
  if (!userId) return null;

  return prisma.shop.findFirst({
    where: { id: shopId, userId: userId }, // NOTE: champ `ownerId` à adapter
    select: { id: true },
  });
}

interface ZoneInput {
  name?: string;
  description?: string | null;
  price?: number;
  freeShippingThreshold?: number | null;
  isActive?: boolean;
}

/** Validation manuelle (pas de dépendance). `partial` = PATCH. */
export function parseZoneInput(
  body: unknown,
  partial = false
): { data: ZoneInput } | { error: string } {
  if (!body || typeof body !== 'object') return { error: 'Corps de requête invalide' };
  const b = body as Record<string, unknown>;
  const data: ZoneInput = {};

  if (!partial || b.name !== undefined) {
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (!name || name.length > 80) return { error: 'Nom requis (80 caractères max)' };
    data.name = name;
  }

  if (!partial || b.price !== undefined) {
    const price = Number(b.price);
    if (!Number.isFinite(price) || price < 0) return { error: 'Prix invalide' };
    data.price = price;
  }

  if (b.freeShippingThreshold !== undefined) {
    if (b.freeShippingThreshold === null) {
      data.freeShippingThreshold = null; // désactive la gratuité
    } else {
      const t = Number(b.freeShippingThreshold);
      if (!Number.isFinite(t) || t <= 0) return { error: 'Seuil de gratuité invalide' };
      data.freeShippingThreshold = t;
    }
  }

  if (b.description !== undefined) {
    if (b.description !== null && typeof b.description !== 'string') {
      return { error: 'Description invalide' };
    }
    const d = (b.description as string | null)?.trim() || null;
    if (d && d.length > 200) return { error: 'Description trop longue (200 max)' };
    data.description = d;
  }

  if (b.isActive !== undefined) {
    if (typeof b.isActive !== 'boolean') return { error: 'isActive invalide' };
    data.isActive = b.isActive;
  }

  return { data };
}

/**
 * Source de vérité du prix de livraison — à appeler côté serveur à la création
 * de la commande. Ne jamais faire confiance au prix envoyé par le client.
 */
/**
 * Source de vérité du prix de livraison — à appeler côté serveur à la création
 * de la commande avec un sous-total calculé depuis la DB (jamais depuis le client).
 */
export async function resolveDeliveryFee(
  shopId: string,
  deliveryZoneId: string | null | undefined,
  subtotal: number
) {
  const activeCount = await prisma.deliveryZone.count({
    where: { shopId, isActive: true },
  });

  // La boutique n'utilise pas les zones : pas de frais
  if (activeCount === 0) return { zone: null, fee: 0 };

  if (!deliveryZoneId) {
    throw new DeliveryZoneError('Veuillez choisir une zone de livraison');
  }

  const zone = await prisma.deliveryZone.findFirst({
    where: { id: deliveryZoneId, shopId, isActive: true },
  });
  if (!zone) throw new DeliveryZoneError('Zone de livraison invalide');

  return { zone, fee: computeZoneFee(zone, subtotal) };
}