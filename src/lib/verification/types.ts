import { VerificationChannel, VerificationStatus } from "@prisma/client";

export type SendVerificationInput = {
  phone: string; // E.164
  orderId: string;
  merchantName: string;
  amount: number; // smallest unit
  channel: VerificationChannel;
};

export type SendVerificationResult = {
  providerRef: string;
  status: VerificationStatus;
  raw: unknown;
};

// Real IVR/WhatsApp/SMS providers are out of scope for MVP — this interface
// exists so a real provider (Twilio Verify/Voice, WhatsApp Business API, an
// SMS gateway) can be dropped in later without touching the order-intake
// flow or the VerificationCall model.
export interface VerificationProvider {
  send(input: SendVerificationInput): Promise<SendVerificationResult>;
}
