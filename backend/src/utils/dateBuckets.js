const pad2 = (n) => String(n).padStart(2, "0");

export const toDate = (timestampMs = Date.now()) => new Date(timestampMs);

export const dateKeyUtc = (date) => {
  const y = date.getUTCFullYear();
  const m = pad2(date.getUTCMonth() + 1);
  const d = pad2(date.getUTCDate());
  return `${y}-${m}-${d}`;
};

export const monthKeyUtc = (date) => {
  const y = date.getUTCFullYear();
  const m = pad2(date.getUTCMonth() + 1);
  return `${y}-${m}`;
};

export const hourKeyUtc = (date) => pad2(date.getUTCHours());

const startOfUtcDay = (date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

export const weekKeyUtc = (date) => {
  const d = startOfUtcDay(date);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad2(weekNo)}`;
};

export const getBucketKeys = (timestampMs = Date.now()) => {
  const date = toDate(timestampMs);
  return {
    timestampMs,
    dateKey: dateKeyUtc(date),
    weekKey: weekKeyUtc(date),
    monthKey: monthKeyUtc(date),
    hourKey: hourKeyUtc(date),
  };
};

export const makeHourlyBreakdown = (hourly = {}) => {
  const result = {};
  for (let hour = 0; hour < 24; hour += 1) {
    const key = pad2(hour);
    result[key] = Number(hourly[key] ?? 0);
  }
  return result;
};
