import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const monthRegex = /^\d{4}-\d{2}$/;
const weekRegex = /^\d{4}-W\d{2}$/;

export const dailyReportQuerySchema = z.object({
  date: z.string().regex(dateRegex).optional(),
});

export const weeklyReportQuerySchema = z.object({
  week: z.string().regex(weekRegex).optional(),
});

export const monthlyReportQuerySchema = z.object({
  month: z.string().regex(monthRegex).optional(),
});
