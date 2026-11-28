// src/app/(admin)/dashboard/shop/[id]/delivery-zones/page.tsx

import { DeliveryZonesManager } from '@/components/admin/DeliveryZonesManager';
import { prisma } from '@/lib/prisma';


export default async function DeliveryZonesPage({ 
  params,
  searchParams,
}: { 
  params: { id: string };
  searchParams: { action?: string };
}) {
    const { id } = await params;
    const {action} = await searchParams;
  const zones = await prisma.deliveryZone.findMany({
    where: { shopId: id },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });

  const showNewForm = action === 'new';

  return (
    <div className="space-y-6">
       {/* <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Products</h2>
          <p className="text-gray-600">Manage your store products</p>
        </div>
        <ProductFormModal shopId={id} trigger="button" />
      </div>

      <ProductsList products={products} shopId={id} />  */}
     <DeliveryZonesManager shopId={id} initialZones={zones} />
    </div>
  );
}