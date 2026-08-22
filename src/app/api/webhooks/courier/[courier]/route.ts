import { NextRequest, NextResponse } from "next/server";
import { CourierName, ShipmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCourierProvider } from "@/lib/couriers";
import { recordPhoneOrderEvent } from "@/lib/risk";

// Best-effort mapping from a terminal courier shipment status to our Order
// lifecycle. Couriers vary in how granular their statuses are, so this is
// deliberately conservative — anything not delivered/returned just moves the
// shipment forward without touching order status.
const TERMINAL_ORDER_STATUS: Partial<Record<ShipmentStatus, "DELIVERED" | "REJECTED" | "RETURNED">> = {
  DELIVERED: "DELIVERED",
  RETURNED: "REJECTED", // courier "returned" typically means refused at the doorstep for COD
};

function isAuthorized(req: NextRequest) {
  const expected = process.env.COURIER_WEBHOOK_SECRET;
  if (!expected) return false;
  const header = req.headers.get("x-webhook-secret");
  const query = req.nextUrl.searchParams.get("secret");
  return header === expected || query === expected;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ courier: string }> }) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { courier: courierParam } = await params;
  const courier = courierParam.toUpperCase() as CourierName;
  if (!["STEADFAST", "PATHAO", "REDX"].includes(courier)) {
    return NextResponse.json({ error: "Unknown courier" }, { status: 400 });
  }

  const payload = await req.json();
  const provider = getCourierProvider(courier);
  const update = provider.parseWebhookStatus(payload);
  if (!update) {
    return NextResponse.json({ error: "Could not parse webhook payload" }, { status: 400 });
  }

  const shipment = await prisma.courierShipment.findFirst({
    where: { courier, consignmentId: update.consignmentId },
    include: { order: true },
  });
  if (!shipment) {
    return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
  }

  await prisma.courierShipment.update({
    where: { id: shipment.id },
    data: {
      status: update.status,
      trackingEvents: { push: { at: update.occurredAt.toISOString(), raw: update.raw as object } },
    },
  });

  const orderStatus = TERMINAL_ORDER_STATUS[update.status];
  if (orderStatus) {
    await prisma.order.update({ where: { id: shipment.orderId }, data: { status: orderStatus } });

    await recordPhoneOrderEvent({
      phone: shipment.order.phone,
      merchantId: shipment.merchantId,
      orderId: shipment.orderId,
      eventType: orderStatus === "DELIVERED" ? "DELIVERED" : "REJECTED",
      amount: shipment.codAmount,
    });
  }

  return NextResponse.json({ ok: true });
}
