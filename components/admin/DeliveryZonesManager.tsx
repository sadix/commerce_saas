// src/components/admin/DeliveryZonesManager.tsx
'use client';

import { useState } from 'react';
import { Plus, Trash2, Edit, Truck } from 'lucide-react';

export interface DeliveryZone {
  id: string;
  name: string;
  description: string | null;
  price: number;
  freeShippingThreshold: number | null;
  isActive: boolean;
}

interface Props {
  shopId: string;
  initialZones?: DeliveryZone[];
}

// NOTE: remplace par ton helper de formatage de devise si tu en as un
const formatPrice = (n: number) => `${new Intl.NumberFormat('fr-FR').format(n)} FCFA`;

const emptyForm = { name: '', description: '', price: '', freeShippingThreshold: '' };

export function DeliveryZonesManager({ shopId, initialZones = [] }: Props) {
  const [zones, setZones] = useState<DeliveryZone[]>(initialZones);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const base = `/api/shops/${shopId}/delivery-zones`;

  const resetForm = () => {
    setFormData(emptyForm);
    setShowForm(false);
    setEditingId(null);
    setError(null);
  };

  const startEdit = (zone: DeliveryZone) => {
    setFormData({
      name: zone.name,
      description: zone.description ?? '',
      price: String(zone.price),
      freeShippingThreshold:
        zone.freeShippingThreshold != null ? String(zone.freeShippingThreshold) : '',
    });
    setEditingId(zone.id);
    setShowForm(true);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name: formData.name,
      description: formData.description || null,
      price: parseFloat(formData.price),
      // champ vide => null (pas de gratuité)
      freeShippingThreshold: formData.freeShippingThreshold
        ? parseFloat(formData.freeShippingThreshold)
        : null,
    };

    try {
      const response = await fetch(editingId ? `${base}/${editingId}` : base, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || 'Échec de l’enregistrement');
        return;
      }

      setZones((prev) =>
        editingId ? prev.map((z) => (z.id === editingId ? result : z)) : [...prev, result]
      );
      resetForm();
    } catch (err) {
      console.error('Failed to save delivery zone:', err);
      setError('Erreur réseau');
    } finally {
      setSaving(false);
    }
  };

  // Optimistic UI avec rollback
  const toggleActive = async (zone: DeliveryZone) => {
    const previous = zones;
    setZones(zones.map((z) => (z.id === zone.id ? { ...z, isActive: !z.isActive } : z)));

    try {
      const response = await fetch(`${base}/${zone.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !zone.isActive }),
      });
      if (!response.ok) throw new Error('toggle failed');
    } catch (err) {
      console.error(err);
      setZones(previous);
    }
  };

  const handleDelete = async (zone: DeliveryZone) => {
    if (!confirm(`Supprimer la zone « ${zone.name} » ?`)) return;

    try {
      const response = await fetch(`${base}/${zone.id}`, { method: 'DELETE' });
      if (response.ok) setZones((prev) => prev.filter((z) => z.id !== zone.id));
    } catch (err) {
      console.error('Failed to delete delivery zone:', err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="font-semibold flex items-center gap-2">
          <Truck className="w-4 h-4" />
          Zones de livraison
        </h3>
        <button
          onClick={() => (showForm ? resetForm() : setShowForm(true))}
          className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Ajouter une zone
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="border rounded-lg p-4 bg-gray-50 space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Nom (ex: Dakar Plateau)"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              maxLength={80}
              className="col-span-2 px-3 py-2 border rounded"
            />
            <input
              type="number"
              min="0"
              step="1"
              placeholder="Prix (FCFA)"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              required
              className="px-3 py-2 border rounded"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Description (optionnel, ex: Livraison sous 24h)"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              maxLength={200}
              className="col-span-2 px-3 py-2 border rounded"
            />
            <input
              type="number"
              min="1"
              step="1"
              placeholder="Gratuite dès (FCFA)"
              value={formData.freeShippingThreshold}
              onChange={(e) =>
                setFormData({ ...formData, freeShippingThreshold: e.target.value })
              }
              className="px-3 py-2 border rounded"
            />
          </div>
          <p className="text-xs text-gray-500">
            « Gratuite dès » : laisse vide pour ne jamais offrir la livraison dans cette zone.
          </p>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {editingId ? 'Enregistrer' : 'Ajouter'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 border rounded hover:bg-gray-50"
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      {zones.length > 0 ? (
        <div className="space-y-2">
          {zones.map((zone) => (
            <div
              key={zone.id}
              className={`flex items-center justify-between border rounded-lg p-3 ${
                zone.isActive ? '' : 'opacity-60'
              }`}
            >
              <div className="flex-1">
                <p className="font-medium">{zone.name}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 mt-1">
                  <span>{zone.price === 0 ? 'Gratuit' : formatPrice(zone.price)}</span>
                  {zone.freeShippingThreshold != null && zone.price > 0 && (
                    <span className="text-green-700">
                      Gratuite dès {formatPrice(zone.freeShippingThreshold)}
                    </span>
                  )}
                  {zone.description && <span>{zone.description}</span>}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <label className="flex items-center gap-2 text-sm text-gray-600 mr-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zone.isActive}
                    onChange={() => toggleActive(zone)}
                  />
                  Active
                </label>
                <button
                  onClick={() => startEdit(zone)}
                  className="text-gray-600 hover:text-gray-900 p-2"
                  aria-label="Modifier"
                >
                  <Edit className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(zone)}
                  className="text-red-600 hover:text-red-800 p-2"
                  aria-label="Supprimer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-500 text-center py-4">
          Aucune zone de livraison. Sans zone, la livraison n’est pas facturée.
        </p>
      )}
    </div>
  );
}