import { CWALocation, CWAWeekLocation, SunTimes } from "./types";

export function getCWAKey(): string {
  return process.env.CWA_API_KEY || process.env.CWAKey || "";
}

async function fetchDataset(id: string, params: Record<string, string> = {}) {
  const key = getCWAKey();
  if (!key) throw new Error("Missing CWA API Key");
  const url = new URL(`https://opendata.cwa.gov.tw/api/v1/rest/datastore/${id}`);
  url.search = new URLSearchParams({ Authorization: key, ...params }).toString();
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`CWA ${id}: HTTP ${response.status}`);
  const data = await response.json();
  if (data.success !== "true" && data.success !== true) throw new Error(`CWA ${id}: invalid response`);
  return data.records;
}

export async function fetchCWA36hForecast(): Promise<CWALocation[]> {
  const records = await fetchDataset("F-C0032-001");
  if (!records?.location?.length) throw new Error("CWA 36h forecast is empty");
  return records.location;
}

export async function fetchCWAWeekForecast(): Promise<CWAWeekLocation[]> {
  const records = await fetchDataset("F-D0047-091");
  const locations = records?.Locations?.[0]?.Location;
  if (!locations?.length) throw new Error("CWA week forecast is empty");
  return locations;
}

export async function fetchCWASunriseSunset(now = new Date()): Promise<Record<string, SunTimes>> {
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
  const records = await fetchDataset("A-B0062-001", { Date: today });
  const result: Record<string, SunTimes> = {};
  for (const location of records?.locations?.location ?? []) {
    const time = location.time?.find((item: { Date: string }) => item.Date === today);
    if (time) result[location.CountyName] = { sunrise: time.SunRiseTime || null, sunset: time.SunSetTime || null };
  }
  return result;
}
