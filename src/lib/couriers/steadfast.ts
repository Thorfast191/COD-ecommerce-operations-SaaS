import { CourierName, ShipmentStatus } from "@prisma/client";
import type { CourierProvider, CreateConsignmentInput, CreateConsignmentResult, TrackingUpdate } from "./types";

// Steadfast (portal.packzy.com) REST API. Docs: https://docs.google.com/document/steadfast-api
// (public API key + secret key, sent as headers).
//
// If STEADFAST_API_KEY is not configured, this provider runs in demo mode:
// it fabricates a consignment id and status locally instead of calling out,
// so the rest of the app (dispatch, tracking, dashboard) works end-to-end
// without live courier credentials.

const STEADFAST_STATUS_MAP: Record<string, ShipmentStatus> = {
  pending: "PENDING",
  in_review: "PENDING",
  approved: "CONSIGNMENT_CREATED",
  at_dispatch_hub: "IN_TRANSIT",
  in_transit: "IN_TRANSIT",
  delivered: "DELIVERED",
  partial_delivered: "PARTIAL_DELIVERED",
  cancelled: "CANCELED",
  returned: "RETURNED",
  lost: "LOST",
};

function isLiveMode() {
  return Boolean(process.env.STEADFAST_API_KEY && process.env.STEADFAST_SECRET_KEY);
}

export class SteadfastProvider implements CourierProvider {
  readonly name: CourierName = "STEADFAST";

  private baseUrl = process.env.STEADFAST_BASE_URL ?? "https://portal.packzy.com/api/v1";

  private headers() {
    return {
      "Content-Type": "application/json",
      "Api-Key": process.env.STEADFAST_API_KEY ?? "",
      "Secret-Key": process.env.STEADFAST_SECRET_KEY ?? "",
    };
  }

  async createConsignment(input: CreateConsignmentInput): Promise<CreateConsignmentResult> {
    if (!isLiveMode()) {
      const fakeId = `SF-DEMO-${input.invoiceRef.slice(-8).toUpperCase()}`;
      return {
        consignmentId: fakeId,
        trackingUrl: `https://demo.steadfast.local/track/${fakeId}`,
        raw: { demo: true, input },
      };
    }

    const res = await fetch(`${this.baseUrl}/create_order`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        invoice: input.invoiceRef,
        recipient_name: input.recipientName,
        recipient_phone: input.recipientPhone,
        recipient_address: input.recipientAddress,
        cod_amount: input.codAmount / 100,
        note: input.itemDescription,
      }),
    });

    if (!res.ok) {
      throw new Error(`Steadfast create_order failed: ${res.status} ${await res.text()}`);
    }

    const data = await res.json();
    return {
      consignmentId: String(data.consignment?.consignment_id ?? data.consignment_id),
      trackingUrl: data.consignment?.tracking_code
        ? `https://steadfast.com.bd/t/${data.consignment.tracking_code}`
        : undefined,
      raw: data,
    };
  }

  async getStatus(consignmentId: string): Promise<TrackingUpdate> {
    if (!isLiveMode() || consignmentId.startsWith("SF-DEMO-")) {
      return {
        consignmentId,
        status: "IN_TRANSIT",
        raw: { demo: true },
        occurredAt: new Date(),
      };
    }

    const res = await fetch(`${this.baseUrl}/status_by_cid/${consignmentId}`, {
      headers: this.headers(),
    });

    if (!res.ok) {
      throw new Error(`Steadfast status_by_cid failed: ${res.status} ${await res.text()}`);
    }

    const data = await res.json();
    const rawStatus = String(data.delivery_status ?? "pending");
    return {
      consignmentId,
      status: STEADFAST_STATUS_MAP[rawStatus] ?? "PENDING",
      raw: data,
      occurredAt: new Date(),
    };
  }

  parseWebhookStatus(payload: unknown): TrackingUpdate | null {
    if (!payload || typeof payload !== "object") return null;
    const body = payload as Record<string, unknown>;
    const consignmentId = String(body.consignment_id ?? body.cid ?? "");
    const rawStatus = String(body.delivery_status ?? body.status ?? "");
    if (!consignmentId || !rawStatus) return null;

    return {
      consignmentId,
      status: STEADFAST_STATUS_MAP[rawStatus] ?? "PENDING",
      raw: payload,
      occurredAt: new Date(),
    };
  }
}
