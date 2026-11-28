import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getOwnedShop, parseZoneInput } from '@/lib/delivery';

type Ctx = { params: Promise<{ id: string; zoneId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { id, zoneId } = await params;

  const shop = await getOwnedShop(id);
  if (!shop) return NextResponse.json({ error: 'Non autorisé' }, { status: 403 });

  const parsed = parseZoneInput(await req.json().catch(() => null), true);
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  // updateMany avec shopId : garantit que la zone appartient bien à cette boutique
  const result = await prisma.deliveryZone.updateMany({
    where: { id: zoneId, shopId: id },
    data: parsed.data,
  });
  if (result.count === 0) {
    return NextResponse.json({ error: 'Zone introuvable' }, { status: 404 });
  }

  const zone = await prisma.deliveryZone.findUnique({ where: { id: zoneId } });
  return NextResponse.json(zone);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id, zoneId } = await params;

  const shop = await getOwnedShop(id);
  if (!shop) return NextResponse.json({ error: 'Non autorisé' }, { status: 403 });

  // Les commandes passées gardent leur snapshot (deliveryZoneName / deliveryFee)
  const result = await prisma.deliveryZone.deleteMany({ where: { id: zoneId, shopId: id } });
  if (result.count === 0) {
    return NextResponse.json({ error: 'Zone introuvable' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}