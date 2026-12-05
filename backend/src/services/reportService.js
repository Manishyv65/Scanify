import {
  getDailyReport,
  getMonthlyReport,
  getSummary,
  getWeeklyReport,
} from "../db/repositories/statsRepository.js";
import { dateKeyUtc, monthKeyUtc, toDate, weekKeyUtc } from "../utils/dateBuckets.js";

export async function fetchDailyReport(uid, date) {
  const dateKey = date ?? dateKeyUtc(toDate());
  return getDailyReport(uid, dateKey);
}

export async function fetchWeeklyReport(uid, week) {
  const weekKey = week ?? weekKeyUtc(toDate());
  return getWeeklyReport(uid, weekKey);
}

export async function fetchMonthlyReport(uid, month) {
  const monthKey = month ?? monthKeyUtc(toDate());
  return getMonthlyReport(uid, monthKey);
}

export async function fetchSummaryReport(uid) {
  return getSummary(uid);
}
