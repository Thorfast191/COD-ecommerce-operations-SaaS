import { CourierName, ShipmentStatus } from "@prisma/client";

export type CreateConsignmentInput = {
  invoiceRef: string; // our order id, used as the courier's merchant invoice/reference
  recipientName: string;
  recipientPhone: string; // E.164
  recipientAddress: string;
  district?: string;
  codAmount: number; // smallest currency unit (paisa)
  itemDescription: string;
};

export type CreateConsignmentResult = {
  consignmentId: string;
  trackingUrl?: string;
  raw: unknown;
};

export type TrackingUpdate = {
  consignmentId: string;
  status: ShipmentStatus;
  raw: unknown;
  occurredAt: Date;
};

// One interface, many couriers. Courier APIs in this market change shape and
// availability often, so every call site (order dispatch, webhook handlers,
// polling jobs) talks to this interface only — never to a courier SDK
// directly — and provider selection happens once, in getCourierProvider().
export interface CourierProvider {
  readonly name: CourierName;
  createConsignment(input: CreateConsignmentInput): Promise<CreateConsignmentResult>;
  getStatus(consignmentId: string): Promise<TrackingUpdate>;
  // Normalizes a raw inbound webhook payload from this courier into our
  // ShipmentStatus enum. Kept separate from getStatus so webhook handlers
  // don't need to make an extra outbound call.
  parseWebhookStatus(payload: unknown): TrackingUpdate | null;
}
