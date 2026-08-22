import { PrismaClient, OrderStatus, PhoneEventType, VerificationStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { recomputeGlobalPhoneProfile } from "../src/lib/risk";

const prisma = new PrismaClient();

const DISTRICTS = ["Dhaka", "Chattogram", "Khulna", "Rajshahi", "Sylhet", "Barishal"];

const PRODUCTS = [
  { name: "Cotton Panjabi", price: 1200_00 },
  { name: "Ladies Saree", price: 2500_00 },
  { name: "Kids T-Shirt (3pk)", price: 900_00 },
  { name: "Bluetooth Earbuds", price: 1500_00 },
  { name: "Skincare Combo", price: 1100_00 },
  { name: "Leather Wallet", price: 800_00 },
];

const CUSTOMER_NAMES = [
  "Rahim Uddin", "Karim Sheikh", "Fatema Begum", "Nusrat Jahan", "Abdul Kader",
  "Salma Khatun", "Jashim Molla", "Rina Akter", "Mizanur Rahman", "Taslima Akter",
  "Shahin Alam", "Ruma Begum", "Delwar Hossain", "Poly Rani", "Farid Ahmed",
  "Shirin Sultana", "Aminul Islam", "Nasrin Sultana", "Habibur Rahman", "Jesmin Ara",
];

// A deliberately shared pool of phone numbers so seeded orders from
// different merchants collide on the same customer — this is what makes the
// cross-merchant risk pool (GlobalPhoneProfile) show non-trivial numbers.
const SHARED_PHONES = Array.from({ length: 30 }, (_, i) => {
  const n = 1710000000 + i * 137;
  return `+880${n}`;
});

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// A minority of phones are "serial rejecters" — weighted heavily toward
// REJECTED/RETURNED outcomes across every merchant they touch, so the risk
// pool has an obvious high-risk cohort to demo against.
const BAD_ACTOR_PHONES = new Set(SHARED_PHONES.slice(0, 5));

function weightedOutcome(phone: string): OrderStatus {
  const isBadActor = BAD_ACTOR_PHONES.has(phone);
  const roll = Math.random();
  if (isBadActor) {
    if (roll < 0.55) return "REJECTED";
    if (roll < 0.75) return "RETURNED";
    return "DELIVERED";
  }
  if (roll < 0.08) return "REJECTED";
  if (roll < 0.15) return "RETURNED";
  return "DELIVERED";
}

async function seedMerchant(name: string, slug: string, ownerEmail: string) {
  const passwordHash = await bcrypt.hash("password123", 10);

  const merchant = await prisma.merchant.create({
    data: {
      name,
      slug,
      users: { create: { email: ownerEmail, passwordHash, role: "OWNER" } },
      subscription: {
        create: { plan: "STARTER", status: "ACTIVE", trialEndsAt: null },
      },
    },
  });

  const orderCount = randomInt(25, 40);

  for (let i = 0; i < orderCount; i++) {
    const phone = Math.random() < 0.7 ? pick(SHARED_PHONES) : `+8801${randomInt(300000000, 999999999)}`;
    const customerName = pick(CUSTOMER_NAMES);
    const district = pick(DISTRICTS);
    const product = pick(PRODUCTS);
    const qty = randomInt(1, 3);
    const amount = product.price * qty;

    const customer = await prisma.customer.upsert({
      where: { merchantId_phone: { merchantId: merchant.id, phone } },
      create: { merchantId: merchant.id, phone, name: customerName, address: `House ${randomInt(1, 200)}, Road ${randomInt(1, 20)}, ${district}` },
      update: {},
    });

    const finalStatus = weightedOutcome(phone);
    const daysAgo = randomInt(0, 45);
    const createdAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);

    const order = await prisma.order.create({
      data: {
        merchantId: merchant.id,
        customerId: customer.id,
        phone,
        status: finalStatus,
        items: [{ name: product.name, qty, price: product.price }],
        amount,
        address: customer.address ?? `${district} Sadar`,
        district,
        createdAt,
        // riskTier/riskScore left at defaults here — computed at true intake
        // time via assessPhoneRisk(); seed data backfills history instead.
      },
    });

    const verifStatus: VerificationStatus = finalStatus === "CANCELED" ? "DECLINED" : "CONFIRMED";
    await prisma.verificationCall.create({
      data: {
        merchantId: merchant.id,
        orderId: order.id,
        channel: pick(["IVR", "WHATSAPP", "SMS"] as const),
        status: verifStatus,
        providerRef: `seed-${order.id}`,
        attemptedAt: createdAt,
        respondedAt: createdAt,
      },
    });

    if (finalStatus !== "PENDING_VERIFICATION" && finalStatus !== "UNVERIFIED") {
      const shipmentStatus =
        finalStatus === "DELIVERED" ? "DELIVERED" : finalStatus === "RETURNED" || finalStatus === "REJECTED" ? "RETURNED" : "IN_TRANSIT";

      await prisma.courierShipment.create({
        data: {
          merchantId: merchant.id,
          orderId: order.id,
          courier: "STEADFAST",
          consignmentId: `SF-SEED-${order.id.slice(-8).toUpperCase()}`,
          status: shipmentStatus,
          codAmount: amount,
          trackingEvents: [{ at: createdAt.toISOString(), raw: { seed: true } }],
        },
      });

      const eventType: PhoneEventType =
        finalStatus === "DELIVERED" ? "DELIVERED" : finalStatus === "REJECTED" ? "REJECTED" : finalStatus === "RETURNED" ? "RETURNED" : "CANCELED";

      await prisma.phoneOrderEvent.create({
        data: { phone, merchantId: merchant.id, orderId: order.id, eventType, amount, createdAt },
      });
    }
  }

  return merchant;
}

async function main() {
  console.log("Seeding merchants and orders…");

  await seedMerchant("Dhaka Fashion House", "dhaka-fashion-house", "owner@dhakafashion.example");
  await seedMerchant("Chattogram Gadget Bazaar", "chattogram-gadget-bazaar", "owner@gadgetbazaar.example");
  await seedMerchant("Sylhet Beauty Corner", "sylhet-beauty-corner", "owner@beautycorner.example");

  console.log("Recomputing global phone risk profiles…");
  const distinctPhones = await prisma.phoneOrderEvent.findMany({
    select: { phone: true },
    distinct: ["phone"],
  });
  for (const { phone } of distinctPhones) {
    await recomputeGlobalPhoneProfile(phone);
  }

  console.log(`Done. Seeded ${distinctPhones.length} distinct phone profiles.`);
  console.log("Demo login: owner@dhakafashion.example / password123 (and the other two merchants above)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
