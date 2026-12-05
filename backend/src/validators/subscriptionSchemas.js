import { z } from "zod";

export const verifyPlayPurchaseSchema = z.object({
  purchaseToken: z.string().min(1).max(4096),
  productId: z.string().min(1).max(200).optional(),
});
