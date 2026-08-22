import { CourierName } from "@prisma/client";
import type { CourierProvider } from "./types";
import { SteadfastProvider } from "./steadfast";
import { PathaoProvider } from "./pathao";
import { StubCourierProvider } from "./stub";

const providers: Record<CourierName, CourierProvider> = {
  STEADFAST: new SteadfastProvider(),
  PATHAO: new PathaoProvider(),
  REDX: new StubCourierProvider("REDX"),
};

export function getCourierProvider(courier: CourierName): CourierProvider {
  return providers[courier];
}

export * from "./types";
