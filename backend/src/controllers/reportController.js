import {
  fetchDailyReport,
  fetchMonthlyReport,
  fetchSummaryReport,
  fetchWeeklyReport,
} from "../services/reportService.js";

export async function getDaily(req, res) {
  const report = await fetchDailyReport(req.user.uid, req.validatedQuery.date);
  res.json({
    success: true,
    data: report,
  });
}

export async function getWeekly(req, res) {
  const report = await fetchWeeklyReport(req.user.uid, req.validatedQuery.week);
  res.json({
    success: true,
    data: report,
  });
}

export async function getMonthly(req, res) {
  const report = await fetchMonthlyReport(req.user.uid, req.validatedQuery.month);
  res.json({
    success: true,
    data: report,
  });
}

export async function getSummary(req, res) {
  const report = await fetchSummaryReport(req.user.uid);
  res.json({
    success: true,
    data: report,
  });
}
