import { z } from "zod";

const detailsSchema = z
  .object({
    calories: z.number().optional(),
    protein: z.string().optional(),
    carbs: z.string().optional(),
    fat: z.string().optional(),
    sugar: z.string().optional(),
    fiber: z.string().optional(),
    sodium: z.string().optional(),
    cholesterol: z.string().optional(),
    saturatedFat: z.string().optional(),
    salt: z.string().optional(),
    allergens: z.array(z.string()).optional(),
    dosage: z.string().optional(),
    sideEffects: z.array(z.string()).optional(),
    interactions: z.array(z.string()).optional(),
    healthScore: z.number().optional(),
    ingredients: z.array(z.string()).max(100).optional(),
  })
  .partial()
  .optional();

export const recordScanSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(160).optional(),
  itemId: z.string().trim().min(1).max(160),
  type: z.enum(["food", "medicine"]),
  name: z.string().trim().min(1).max(220),
  score: z.string().trim().min(1).max(80),
  icon: z.string().trim().min(1).max(12),
  details: detailsSchema,
  timestamp: z.number().int().positive().optional(),
});

export const listScansQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional().default(120),
});

export const deleteScanParamsSchema = z.object({
  scanId: z.string().trim().min(1).max(120),
});
