"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function OrderActions({
  orderId,
  status,
  hasShipment,
}: {
  orderId: string;
  status: string;
  hasShipment: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function verify(decision: "VERIFIED" | "UNVERIFIED") {
    setLoading(decision);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) throw new Error("Could not update verification status");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(null);
    }
  }

  async function dispatch() {
    setLoading("dispatch");
    setError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courier: "STEADFAST" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Could not dispatch order");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(null);
    }
  }

  const canVerify = status === "PENDING_VERIFICATION" || status === "UNVERIFIED";
  const canDispatch = !hasShipment && (status === "VERIFIED" || status === "PENDING_VERIFICATION");

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canVerify && (
          <>
            <button
              onClick={() => verify("VERIFIED")}
              disabled={loading !== null}
              className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {loading === "VERIFIED" ? "Marking…" : "Mark verified"}
            </button>
            <button
              onClick={() => verify("UNVERIFIED")}
              disabled={loading !== null}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              {loading === "UNVERIFIED" ? "Marking…" : "Mark unverified"}
            </button>
          </>
        )}
        {canDispatch && (
          <button
            onClick={dispatch}
            disabled={loading !== null}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {loading === "dispatch" ? "Dispatching…" : "Dispatch via Steadfast"}
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
