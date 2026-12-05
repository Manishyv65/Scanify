import { z } from "zod";

const metricsSchema = z
  .object({
    weight: z.string().max(12),
    height: z.string().max(12),
    age: z.string().max(12),
    gender: z.string().max(32),
  })
  .strict();

export const updateSettingsSchema = z
  .object({
    theme: z.enum(["dark", "light"]).optional(),
    notifPush: z.boolean().optional(),
    notifExpiry: z.boolean().optional(),
    dietaryPrefs: z.array(z.string().min(1).max(40)).max(20).optional(),
    hasCompletedOnboarding: z.boolean().optional(),
    physicalMetrics: metricsSchema.optional(),
    healthConditions: z.array(z.string().min(1).max(60)).max(30).optional(),
    allergies: z.array(z.string().min(1).max(60)).max(30).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one settings field must be provided.",
  });
