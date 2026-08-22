import { MockVerificationProvider } from "./mock-provider";
import type { VerificationProvider } from "./types";

const provider: VerificationProvider = new MockVerificationProvider();

export function getVerificationProvider(): VerificationProvider {
  return provider;
}

export * from "./types";
