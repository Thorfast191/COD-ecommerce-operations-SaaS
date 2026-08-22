import Link from "next/link";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { StatCard } from "@/components/stat-card";
import { RiskBadge, StatusBadge } from "@/components/badges";
import { NewOrderLauncher } from "@/components/new-order-launcher";

function formatBdt(paisa: number) {
  return `৳${(paisa / 100).toLocaleString("en-BD", { maximumFractionDigits: 0 })}`;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; risk?: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  const { status, risk } = await searchParams;

  const merchantId = session.merchantId;

  const [orders, totalCount, deliveredCount, dispatchedOrMoreCount, highRiskCount] = await Promise.all([
    prisma.order.findMany({
      where: {
        merchantId,
        ...(status ? { status: status as never } : {}),
        ...(risk ? { riskTier: risk as never } : {}),
      },
      include: { shipment: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.order.count({ where: { merchantId } }),
    prisma.order.count({ where: { merchantId, status: "DELIVERED" } }),
    prisma.order.count({
      where: { merchantId, status: { in: ["DISPATCHED", "DELIVERED", "REJECTED", "RETURNED"] } },
    }),
    prisma.order.count({ where: { merchantId, riskTier: "HIGH" } }),
  ]);

  const deliverySuccessRate =
    dispatchedOrMoreCount > 0 ? Math.round((deliveredCount / dispatchedOrMoreCount) * 100) : null;

  const filters = [
    { label: "All", href: "/dashboard" },
    { label: "Pending verification", href: "/dashboard?status=PENDING_VERIFICATION" },
    { label: "Verified", href: "/dashboard?status=VERIFIED" },
    { label: "Dispatched", href: "/dashboard?status=DISPATCHED" },
    { label: "High risk", href: "/dashboard?risk=HIGH" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Orders</h1>
        <NewOrderLauncher />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Total orders" value={String(totalCount)} />
        <StatCard
          label="Delivery success rate"
          value={deliverySuccessRate !== null ? `${deliverySuccessRate}%` : "—"}
          hint={`${deliveredCount} of ${dispatchedOrMoreCount} dispatched`}
        />
        <StatCard label="High risk orders" value={String(highRiskCount)} />
        <StatCard label="Delivered" value={String(deliveredCount)} />
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.href}
            href={f.href}
            className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            {f.label}
          </Link>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Customer / phone</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Risk</th>
              <th className="px-4 py-3">Courier</th>
              <th className="px-4 py-3">Created</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link href={`/dashboard/orders/${order.id}`} className="font-medium text-brand-700 hover:underline">
                    {order.phone}
                  </Link>
                </td>
                <td className="px-4 py-3">{formatBdt(order.amount)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={order.status} />
                </td>
                <td className="px-4 py-3">
                  <RiskBadge tier={order.riskTier} />
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {order.shipment ? `${order.shipment.courier} · ${order.shipment.status}` : "—"}
                </td>
                <td className="px-4 py-3 text-slate-500">{order.createdAt.toLocaleDateString("en-GB")}</td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No orders yet. Create one to see verification and risk scoring in action.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
