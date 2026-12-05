import { registerPlugin } from "@capacitor/core";

export interface PlayBillingOffer {
  basePlanId: string;
  offerToken: string;
  formattedPrice?: string;
  priceAmountMicros?: number;
  priceCurrencyCode?: string;
}

export interface PlayBillingProduct {
  productId: string;
  title: string;
  offers: PlayBillingOffer[];
}

export type PlayPurchaseState = "purchased" | "pending" | "unspecified";

export interface PlayPurchaseResult {
  purchaseToken: string;
  orderId: string | null;
  productId: string | null;
  purchaseState: PlayPurchaseState;
}

export interface PlayBillingPlugin {
  queryProducts(options: { productIds: string[] }): Promise<{ products: PlayBillingProduct[] }>;
  purchase(options: {
    productId: string;
    basePlanId: string;
    obfuscatedAccountId: string;
  }): Promise<PlayPurchaseResult>;
  queryPurchases(): Promise<{ purchases: PlayPurchaseResult[] }>;
  addListener(
    eventName: "purchaseUpdate",
    listenerFunc: (purchase: PlayPurchaseResult) => void,
  ): Promise<{ remove: () => void }>;
}

/**
 * Native wrapper around the Google Play Billing Library (v7). Only
 * available on Android — calling this on web/iOS will reject, which is
 * fine here since Pro purchases are Android-only in this app.
 */
const PlayBilling = registerPlugin<PlayBillingPlugin>("PlayBilling");

export default PlayBilling;

/** SHA-256 hex digest, matching the backend's crypto.createHash("sha256")
 * used to tie a Play purchase to a specific Scanify account
 * (BillingFlowParams.obfuscatedAccountId <-> externalAccountIdentifiers
 * check in subscriptionService.js). */
export async function hashAccountId(uid: string): Promise<string> {
  const data = new TextEncoder().encode(uid);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
