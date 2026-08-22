import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

// Manual override: staff mark an order verified/unverified themselves (e.g.
// after calling the customer directly), independent of the automated
// mock-provider outcome recorded at intake.
const bodySchema = z.object({
  decision: z.enum(["VERIFIED", "UNVERIFIED"]),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const order = await prisma.order.findFirst({ where: { id, merchantId: session.merchantId } });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const updated = await prisma.order.update({
    where: { id },
    data: { status: parsed.data.decision },
  });

  return NextResponse.json({ order: updated });
}
