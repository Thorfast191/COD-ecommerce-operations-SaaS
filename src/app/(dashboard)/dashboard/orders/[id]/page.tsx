import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RiskBadge, StatusBadge } from "@/components/badges";
import { OrderActions } from "@/components/order-actions";

function formatBdt(paisa: number) {
  return `৳${(paisa / 100).toLocaleString("en-BD", { maximumFractionDigits: 0 })}`;
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return null;
  const { id } = await params;

  const order = await prisma.order.findFirst({
    where: { id, merchantId: session.merchantId },
    include: { customer: true, verificationCalls: { orderBy: { createdAt: "desc" } }, shipment: true },
  });
  if (!order) notFound();

  const globalProfile = await prisma.globalPhoneProfile.findUnique({ where: { phone: order.phone } });
  const items = order.items as Array<{ name: string; qty: number; price: number }>;

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="text-sm text-brand-600 hover:underline">
        ← Back to orders
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{order.customer.name ?? "Unnamed customer"}</h1>
          <p className="text-slate-500">{order.phone}</p>
        </div>
        <div className="flex gap-2">
          <StatusBadge status={order.status} />
          <RiskBadge tier={order.riskTier} />
        </div>
      </div>

      <OrderActions orderId={order.id} status={order.status} hasShipment={Boolean(order.shipment)} />

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-medium">Order</h2>
          <p className="text-sm text-slate-500">{order.address}{order.district ? `, ${order.district}` : ""}</p>
          <ul className="divide-y divide-slate-100 text-sm">
            {items.map((item, i) => (
              <li key={i} className="flex justify-between py-1.5">
                <span>{item.name} × {item.qty}</span>
                <span>{formatBdt(item.price * item.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t border-slate-100 pt-2 font-medium">
            <span>Total (COD)</span>
            <span>{formatBdt(order.amount)}</span>
          </div>
        </section>

        <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-medium">Risk assessment</h2>
          <p className="text-sm text-slate-500">
            Score {order.riskScore}/100 · {order.riskTier}
          </p>
          <ul className="list-inside list-disc space-y-1 text-sm text-slate-600">
            {order.riskReasons.map((reason, i) => (
              <li key={i}>{reason}</li>
            ))}
            {order.riskReasons.length === 0 && <li>No risk signals at intake.</li>}
          </ul>
          {globalProfile && globalProfile.totalOrders > 0 && (
            <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-500">
              Network-wide: {globalProfile.totalOrders} orders across {globalProfile.merchantsSeen} merchant(s) ·{" "}
              {Math.round(globalProfile.rejectRate * 100)}% reject · {Math.round(globalProfile.returnRate * 100)}% return
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-medium">Verification history</h2>
          <ul className="space-y-2 text-sm">
            {order.verificationCalls.map((call) => (
              <li key={call.id} className="flex items-center justify-between">
                <span>{call.channel}</span>
                <span className="text-slate-500">{call.status}</span>
              </li>
            ))}
            {order.verificationCalls.length === 0 && <li className="text-slate-400">No verification attempts yet.</li>}
          </ul>
        </section>

        <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-medium">Courier shipment</h2>
          {order.shipment ? (
            <div className="space-y-1 text-sm text-slate-600">
              <p>{order.shipment.courier} · {order.shipment.status}</p>
              <p className="text-slate-400">Consignment: {order.shipment.consignmentId ?? "—"}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-400">Not yet dispatched.</p>
          )}
        </section>
      </div>
    </div>
  );
}
