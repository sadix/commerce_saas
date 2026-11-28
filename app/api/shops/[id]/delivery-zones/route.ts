import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getOwnedShop, parseZoneInput, MAX_ZONES_PER_SHOP } from '@/lib/delivery';

// NOTE: Next 15 → params est une Promise (ci-dessous). Next 14 → { params: { shopId: string } } sans await.
type Ctx = { params: Promise<{ id: string }> };

// Public : zones actives, utilisées au checkout
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;

  const zones = await prisma.deliveryZone.findMany({
    where: { shopId: id, isActive: true },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, name: true, description: true, price: true, freeShippingThreshold: true },
  });

  return NextResponse.json(zones);
}

// Propriétaire uniquement
export async function POST(req: Request, { params }: Ctx) {
  const { id} = await params;

  const shop = await getOwnedShop(id);
  if (!shop) return NextResponse.json({ error: 'Non autorisé' }, { status: 403 });

  const parsed = parseZoneInput(await req.json().catch(() => null));
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const count = await prisma.deliveryZone.count({ where: { shopId: id } });
  if (count >= MAX_ZONES_PER_SHOP) {
    return NextResponse.json(
      { error: `Maximum ${MAX_ZONES_PER_SHOP} zones par boutique` },
      { status: 400 }
    );
  }

  const zone = await prisma.deliveryZone.create({
    data: {
      shopId: id,
      name: parsed.data.name!,
      description: parsed.data.description ?? null,
      price: parsed.data.price!,
      freeShippingThreshold: parsed.data.freeShippingThreshold ?? null,
      isActive: parsed.data.isActive ?? true,
      position: count,
    },
  });

  return NextResponse.json(zone, { status: 201 });
}