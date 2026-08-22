import { CourierName } from "@prisma/client";
import type { CourierProvider, CreateConsignmentInput, CreateConsignmentResult, TrackingUpdate } from "./types";

// Generic not-yet-implemented provider, parameterized by courier name, so
// adding a new courier to the enum doesn't require a new class until someone
// actually builds the integration.
export class StubCourierProvider implements CourierProvider {
  constructor(public readonly name: CourierName) {}

  async createConsignment(_input: CreateConsignmentInput): Promise<CreateConsignmentResult> {
    throw new Error(`${this.name} integration not yet implemented — stub for MVP`);
  }

  async getStatus(_consignmentId: string): Promise<TrackingUpdate> {
    throw new Error(`${this.name} integration not yet implemented — stub for MVP`);
  }

  parseWebhookStatus(_payload: unknown): TrackingUpdate | null {
    return null;
  }
}
