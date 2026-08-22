import type { SendVerificationInput, SendVerificationResult, VerificationProvider } from "./types";

// Mock provider for MVP: simulates an IVR/WhatsApp/SMS confirmation instead
// of calling a real telephony/messaging vendor. Deterministic-ish outcome so
// demo data looks plausible: most numbers confirm, a minority don't respond.
export class MockVerificationProvider implements VerificationProvider {
  async send(input: SendVerificationInput): Promise<SendVerificationResult> {
    const providerRef = `mock-${input.channel.toLowerCase()}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

    // Simple weighted outcome for demo purposes; a real provider's webhook
    // would report this asynchronously instead.
    const roll = Math.random();
    const status = roll < 0.75 ? "CONFIRMED" : roll < 0.9 ? "NO_RESPONSE" : "DECLINED";

    return {
      providerRef,
      status,
      raw: {
        mock: true,
        channel: input.channel,
        phone: input.phone,
        orderId: input.orderId,
        message: `[${input.merchantName}] Confirm your order of ${(input.amount / 100).toFixed(2)} BDT — reply YES to confirm.`,
      },
    };
  }
}
