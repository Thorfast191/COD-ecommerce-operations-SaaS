import { prisma } from "@/lib/prisma";
import { PhoneEventType, RiskTier } from "@prisma/client";

// Rule-based v1 risk scoring. Combines:
//  - the requesting merchant's own history with this phone (if any)
//  - the cross-merchant aggregate (GlobalPhoneProfile) — the shared risk pool
//
// This is intentionally simple and explainable (merchants need to trust and
// act on a flag) rather than a black-box model. Swap for a learned model
// later without changing the Order.riskTier/riskScore/riskReasons contract.

const MIN_ORDERS_FOR_GLOBAL_SIGNAL = 3;
const HIGH_REJECT_RATE = 0.5;
const MEDIUM_REJECT_RATE = 0.25;
const HIGH_RETURN_RATE = 0.4;
const MEDIUM_RETURN_RATE = 0.2;

export type RiskAssessment = {
  tier: RiskTier;
  score: number; // 0-100, higher = riskier
  reasons: string[];
};

export async function assessPhoneRisk(phone: string, merchantId: string): Promise<RiskAssessment> {
  const reasons: string[] = [];
  let score = 0;

  const [globalProfile, merchantOrders] = await Promise.all([
    prisma.globalPhoneProfile.findUnique({ where: { phone } }),
    prisma.order.findMany({
      where: { merchantId, phone },
      select: { status: true },
    }),
  ]);

  // Merchant's own history with this phone
  const ownTotal = merchantOrders.length;
  const ownRejected = merchantOrders.filter((o) => o.status === "REJECTED").length;
  const ownReturned = merchantOrders.filter((o) => o.status === "RETURNED").length;

  if (ownTotal > 0) {
    const ownBadRate = (ownRejected + ownReturned) / ownTotal;
    if (ownBadRate >= HIGH_REJECT_RATE) {
      score += 45;
      reasons.push(
        `${Math.round(ownBadRate * 100)}% of this customer's past orders with you were rejected/returned`
      );
    } else if (ownBadRate >= MEDIUM_REJECT_RATE) {
      score += 20;
      reasons.push(
        `${Math.round(ownBadRate * 100)}% of this customer's past orders with you were rejected/returned`
      );
    }
  }

  // Cross-merchant signal — only exposed as aggregate rates, never raw events
  if (globalProfile && globalProfile.totalOrders >= MIN_ORDERS_FOR_GLOBAL_SIGNAL) {
    if (globalProfile.rejectRate >= HIGH_REJECT_RATE) {
      score += 40;
      reasons.push(
        `${Math.round(globalProfile.rejectRate * 100)}% reject rate across ${globalProfile.totalOrders} orders network-wide`
      );
    } else if (globalProfile.rejectRate >= MEDIUM_REJECT_RATE) {
      score += 20;
      reasons.push(
        `${Math.round(globalProfile.rejectRate * 100)}% reject rate across ${globalProfile.totalOrders} orders network-wide`
      );
    }

    if (globalProfile.returnRate >= HIGH_RETURN_RATE) {
      score += 25;
      reasons.push(
        `${Math.round(globalProfile.returnRate * 100)}% return rate across ${globalProfile.totalOrders} orders network-wide`
      );
    } else if (globalProfile.returnRate >= MEDIUM_RETURN_RATE) {
      score += 10;
      reasons.push(
        `${Math.round(globalProfile.returnRate * 100)}% return rate across ${globalProfile.totalOrders} orders network-wide`
      );
    }

    if (globalProfile.merchantsSeen >= 3 && score > 0) {
      reasons.push(`flagged pattern spans ${globalProfile.merchantsSeen} merchants`);
    }
  } else if (!globalProfile || globalProfile.totalOrders === 0) {
    reasons.push("no prior order history found — new/unverified number");
    score += 5;
  }

  score = Math.min(100, score);

  let tier: RiskTier = "LOW";
  if (score >= 50) tier = "HIGH";
  else if (score >= 20) tier = "MEDIUM";
  else if (score === 0) tier = "LOW";

  return { tier, score, reasons };
}

// Call after any order status transition that represents a final outcome
// (DELIVERED/REJECTED/RETURNED/CANCELED) or a DISPATCHED milestone. Writes
// the append-only ledger row and rolls it into the aggregate profile.
export async function recordPhoneOrderEvent(params: {
  phone: string;
  merchantId: string;
  orderId: string;
  eventType: PhoneEventType;
  amount: number;
}) {
  const { phone, merchantId, orderId, eventType, amount } = params;

  await prisma.phoneOrderEvent.create({
    data: { phone, merchantId, orderId, eventType, amount },
  });

  await recomputeGlobalPhoneProfile(phone);
}

// Rebuilds the aggregate from the ledger. Simple and correct beats fast for
// MVP volume; revisit with incremental counters if this becomes a hot path.
export async function recomputeGlobalPhoneProfile(phone: string) {
  const events = await prisma.phoneOrderEvent.findMany({
    where: { phone },
    select: { eventType: true, merchantId: true, createdAt: true },
  });

  const totalDelivered = events.filter((e) => e.eventType === "DELIVERED").length;
  const totalRejected = events.filter((e) => e.eventType === "REJECTED").length;
  const totalReturned = events.filter((e) => e.eventType === "RETURNED").length;
  const totalCanceled = events.filter((e) => e.eventType === "CANCELED").length;

  // "totalOrders" = completed outcomes we can score against (denominator for rates)
  const totalOrders = totalDelivered + totalRejected + totalReturned;
  const rejectRate = totalOrders > 0 ? totalRejected / totalOrders : 0;
  const returnRate = totalOrders > 0 ? totalReturned / totalOrders : 0;
  const merchantsSeen = new Set(events.map((e) => e.merchantId)).size;
  const lastEventAt = events.reduce<Date | null>((latest, e) => {
    return !latest || e.createdAt > latest ? e.createdAt : latest;
  }, null);

  let riskTier: RiskTier = "UNKNOWN";
  if (totalOrders >= MIN_ORDERS_FOR_GLOBAL_SIGNAL) {
    if (rejectRate >= HIGH_REJECT_RATE || returnRate >= HIGH_RETURN_RATE) riskTier = "HIGH";
    else if (rejectRate >= MEDIUM_REJECT_RATE || returnRate >= MEDIUM_RETURN_RATE) riskTier = "MEDIUM";
    else riskTier = "LOW";
  }

  await prisma.globalPhoneProfile.upsert({
    where: { phone },
    create: {
      phone,
      totalOrders,
      totalDelivered,
      totalRejected,
      totalReturned,
      totalCanceled,
      rejectRate,
      returnRate,
      riskTier,
      merchantsSeen,
      lastEventAt,
    },
    update: {
      totalOrders,
      totalDelivered,
      totalRejected,
      totalReturned,
      totalCanceled,
      rejectRate,
      returnRate,
      riskTier,
      merchantsSeen,
      lastEventAt,
    },
  });
}
