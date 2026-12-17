const hasNumber = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value);

export const formatNumber = (value: number | null | undefined) => hasNumber(value) ? String(value) : "-";
export const formatRain = (value: number | null | undefined) => hasNumber(value) ? `${value}%` : "-";
export const formatTemperature = (value: number | null | undefined, unit: "C" | "F") => hasNumber(value) ? `${unit === "F" ? Math.round(value * 9 / 5 + 32) : value}°` : "-";
export const formatText = (value: string | null | undefined) => {
  const text = value?.trim();
  return !text || ["-", "－", "資料暫缺"].includes(text) ? "-" : text;
};
export const escapeHTML = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
export const uvLevel = (value: number | null | undefined) => !hasNumber(value) ? "-" : value < 3 ? "低量" : value < 6 ? "中量" : value < 8 ? "高量" : value < 11 ? "過量" : "危險級";

export const weatherIcon = (weather: string) => {
  if (weather.includes("雨")) return "rainy";
  if (weather.includes("晴") && weather.includes("雲")) return "partly_cloudy_day";
  if (weather.includes("晴")) return "wb_sunny";
  if (weather.includes("陰") || weather.includes("雲")) return "cloud";
  return "-";
};
