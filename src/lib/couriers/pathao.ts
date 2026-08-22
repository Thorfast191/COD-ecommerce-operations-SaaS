import { StubCourierProvider } from "./stub";

// Stub — Pathao's Merchant API requires an OAuth client credential exchange
// plus store/city/zone id lookups before an order can be created. Wiring
// that up is future work; this satisfies the CourierProvider interface so
// it can be selected and swapped in without touching call sites.
export class PathaoProvider extends StubCourierProvider {
  constructor() {
    super("PATHAO");
  }
}
