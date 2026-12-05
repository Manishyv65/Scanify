import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
});

export const signupSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
  name: z.string().trim().min(1).max(80),
});

export const googleLoginSchema = z.object({
  idToken: z.string().trim().min(20),
  requestUri: z.string().trim().url().optional(),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  photoURL: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value.startsWith("data:image/") || /^https?:\/\//.test(value), {
      message: "photoURL must be a valid image data URL or http(s) URL.",
    })
    .nullable()
    .optional(),
});
