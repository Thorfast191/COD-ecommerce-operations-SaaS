import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { assessPhoneRisk } from "@/lib/risk";
import { getVerificationProvider } from "@/lib/verification";

const orderItemSchema = z.object({
  name: z.string().min(1),
  qty: z.number().int().positive(),
  price: z.number().int().nonnegative(),
});

const createOrderSchema = z.object({
  customerName: z.string().min(1),
  phone: z.string().min(6),
  address: z.string().min(3),
  district: z.string().optional(),
  items: z.array(orderItemSchema).min(1),
  channel: z.enum(["IVR", "WHATSAPP", "SMS"]).default("SMS"),
});

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createOrderSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { customerName, phone, address, district, items, channel } = parsed.data;
  const merchantId = session.merchantId;
  const normalizedPhone = normalizePhone(phone);
  const amount = items.reduce((sum, i) => sum + i.qty * i.price, 0);

  const customer = await prisma.customer.upsert({
    where: { merchantId_phone: { merchantId, phone: normalizedPhone } },
    create: { merchantId, phone: normalizedPhone, name: customerName, address },
    update: { name: customerName, address },
  });

  const risk = await assessPhoneRisk(normalizedPhone, merchantId);

  const merchant = await prisma.merchant.findUniqueOrThrow({ where: { id: merchantId } });

  const order = await prisma.order.create({
    data: {
      merchantId,
      customerId: customer.id,
      phone: normalizedPhone,
      status: "PENDING_VERIFICATION",
      items,
      amount,
      address,
      district,
      riskTier: risk.tier,
      riskScore: risk.score,
      riskReasons: risk.reasons,
    },
  });

  // Queue verification (mocked provider for MVP)
  const verificationCall = await prisma.verificationCall.create({
    data: {
      merchantId,
      orderId: order.id,
      channel,
      status: "QUEUED",
    },
  });

  const provider = getVerificationProvider();
  const result = await provider.send({
    phone: normalizedPhone,
    orderId: order.id,
    merchantName: merchant.name,
    amount,
    channel,
  });

  const updatedCall = await prisma.verificationCall.update({
    where: { id: verificationCall.id },
    data: {
      status: result.status,
      providerRef: result.providerRef,
      providerMeta: result.raw as object,
      attemptedAt: new Date(),
      respondedAt: result.status === "SENT" || result.status === "QUEUED" ? null : new Date(),
    },
  });

  const orderStatus = result.status === "CONFIRMED" ? "VERIFIED" : order.status;
  const updatedOrder = await prisma.order.update({
    where: { id: order.id },
    data: { status: orderStatus },
  });

  return NextResponse.json({ order: updatedOrder, verificationCall: updatedCall, risk });
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const riskTier = searchParams.get("riskTier");

  const orders = await prisma.order.findMany({
    where: {
      merchantId: session.merchantId,
      ...(status ? { status: status as never } : {}),
      ...(riskTier ? { riskTier: riskTier as never } : {}),
    },
    include: { customer: true, shipment: true, verificationCalls: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json({ orders });
}
