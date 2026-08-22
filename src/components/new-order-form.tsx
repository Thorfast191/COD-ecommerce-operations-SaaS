"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function NewOrderForm({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [district, setDistrict] = useState("");
  const [itemName, setItemName] = useState("");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          phone,
          address,
          district: district || undefined,
          items: [{ name: itemName, qty, price: Math.round(price * 100) }],
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error?.formErrors?.[0] ?? "Could not create order");
      }
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create order");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
      <form onSubmit={onSubmit} className="w-full max-w-md space-y-3 rounded-lg bg-white p-6 shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">New order</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            ✕
          </button>
        </div>

        <input required placeholder="Customer name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <input required placeholder="Phone (01XXXXXXXXX)" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <input required placeholder="Delivery address" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <input placeholder="District (optional)" value={district} onChange={(e) => setDistrict(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />

        <div className="grid grid-cols-3 gap-2">
          <input required placeholder="Item name" value={itemName} onChange={(e) => setItemName(e.target.value)} className="col-span-3 rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1" />
          <input required type="number" min={1} placeholder="Qty" value={qty} onChange={(e) => setQty(Number(e.target.value))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required type="number" min={0} step="0.01" placeholder="Price (BDT)" value={price} onChange={(e) => setPrice(Number(e.target.value))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button type="submit" disabled={loading} className="w-full rounded-md bg-brand-600 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          {loading ? "Submitting…" : "Create & queue verification"}
        </button>
      </form>
    </div>
  );
}
