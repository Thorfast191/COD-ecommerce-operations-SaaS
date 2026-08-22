import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getCourierProvider } from "@/lib/couriers";
import { recordPhoneOrderEvent } from "@/lib/risk";

const bodySchema = z.object({
  courier: z.enum(["STEADFAST", "PATHAO", "REDX"]).default("STEADFAST"),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const order = await prisma.order.findFirst({
    where: { id, merchantId: session.merchantId },
    include: { customer: true, shipment: true },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.shipment) {
    return NextResponse.json({ error: "Order already dispatched" }, { status: 409 });
  }

  const provider = getCourierProvider(parsed.data.courier);
  const itemNames = (order.items as Array<{ name: string }>).map((i) => i.name).join(", ");

  const result = await provider.createConsignment({
    invoiceRef: order.id,
    recipientName: order.customer.name ?? "Customer",
    recipientPhone: order.phone,
    recipientAddress: order.address,
    district: order.district ?? undefined,
    codAmount: order.amount,
    itemDescription: itemNames,
  });

  const shipment = await prisma.courierShipment.create({
    data: {
      merchantId: session.merchantId,
      orderId: order.id,
      courier: parsed.data.courier,
      consignmentId: result.consignmentId,
      status: "CONSIGNMENT_CREATED",
      codAmount: order.amount,
      trackingEvents: [{ at: new Date().toISOString(), raw: result.raw as object }],
    },
  });

  const updatedOrder = await prisma.order.update({
    where: { id: order.id },
    data: { status: "DISPATCHED" },
  });

  await recordPhoneOrderEvent({
    phone: order.phone,
    merchantId: session.merchantId,
    orderId: order.id,
    eventType: "DISPATCHED",
    amount: order.amount,
  });

  return NextResponse.json({ order: updatedOrder, shipment });
}
