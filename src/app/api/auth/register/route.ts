import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSessionToken, hashPassword, setSessionCookie } from "@/lib/auth";

const bodySchema = z.object({
  merchantName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
});

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "merchant"
  );
}

export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { merchantName, email, password } = parsed.data;

  const existing = await prisma.user.findFirst({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const baseSlug = slugify(merchantName);
  let slug = baseSlug;
  let attempt = 0;
  while (await prisma.merchant.findUnique({ where: { slug } })) {
    attempt += 1;
    slug = `${baseSlug}-${attempt}`;
  }

  const passwordHash = await hashPassword(password);

  const merchant = await prisma.merchant.create({
    data: {
      name: merchantName,
      slug,
      users: {
        create: { email, passwordHash, role: "OWNER" },
      },
      subscription: {
        create: {
          plan: "TRIAL",
          status: "TRIALING",
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      },
    },
    include: { users: true },
  });

  const user = merchant.users[0];
  const token = await createSessionToken({
    userId: user.id,
    merchantId: merchant.id,
    email: user.email,
    role: user.role,
  });
  await setSessionCookie(token);

  return NextResponse.json({ merchantId: merchant.id, slug: merchant.slug });
}
