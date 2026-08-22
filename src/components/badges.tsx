import clsx from "clsx";

const RISK_STYLES: Record<string, string> = {
  LOW: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  MEDIUM: "bg-amber-50 text-amber-700 ring-amber-200",
  HIGH: "bg-red-50 text-red-700 ring-red-200",
  UNKNOWN: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function RiskBadge({ tier }: { tier: string }) {
  return (
    <span className={clsx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", RISK_STYLES[tier] ?? RISK_STYLES.UNKNOWN)}>
      {tier}
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  PENDING_VERIFICATION: "bg-slate-100 text-slate-600 ring-slate-200",
  VERIFIED: "bg-blue-50 text-blue-700 ring-blue-200",
  UNVERIFIED: "bg-amber-50 text-amber-700 ring-amber-200",
  CANCELED: "bg-slate-100 text-slate-500 ring-slate-200",
  DISPATCHED: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  DELIVERED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  REJECTED: "bg-red-50 text-red-700 ring-red-200",
  RETURNED: "bg-orange-50 text-orange-700 ring-orange-200",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={clsx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", STATUS_STYLES[status] ?? STATUS_STYLES.PENDING_VERIFICATION)}>
      {status.replaceAll("_", " ")}
    </span>
  );
}
