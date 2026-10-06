import { NextRequest, NextResponse } from "next/server";
import { fetchCWAWeekForecast, fetchCWA36hForecast, fetchCWASunriseSunset } from "@/lib/cwa/client";
import { normalizeCWAWeekLocation, normalizeCWALocation } from "@/lib/cwa/normalize";
import { CountyWeather } from "@/lib/cwa/types";
import { saveAndReadOfficialWeather, type ForecastDataset } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const county = req.nextUrl.searchParams.get("county")?.replace("台", "臺");
  try {
    // 每次先取得官方資料，再經 SQLite 寫入、讀回；不沿用任何舊快取。
    const [week, sun] = await Promise.allSettled([fetchCWAWeekForecast(), fetchCWASunriseSunset()]);
    const now = new Date();
    const weatherMap: Record<string, CountyWeather> = {};
    const warnings: string[] = [];
    let dataset: ForecastDataset = "F-D0047-091";
    if (week.status === "fulfilled") {
      for (const location of week.value) {
        const times = sun.status === "fulfilled" ? sun.value[location.LocationName] : undefined;
        weatherMap[location.LocationName] = normalizeCWAWeekLocation(location, times, now);
      }
    } else {
      dataset = "F-C0032-001";
      warnings.push("一週預報暫時無法取得，目前僅顯示 36 小時預報。");
      for (const location of await fetchCWA36hForecast()) {
        weatherMap[location.locationName] = normalizeCWALocation(location, now);
      }
    }
    if (sun.status === "fulfilled") {
      for (const data of Object.values(weatherMap)) Object.assign(data.current, sun.value[data.county] ?? {});
    } else warnings.push("日出日沒資料暫時無法取得。");
    if (!Object.keys(weatherMap).length) throw new Error("CWA forecast unavailable");
    if (county && !weatherMap[county]) return NextResponse.json({ error: "查無此縣市預報" }, { status: 404 });
    let stored: Record<string, CountyWeather>;
    try {
      stored = saveAndReadOfficialWeather(weatherMap, dataset, sun.status === "fulfilled" ? "A-B0062-001" : null);
    } catch {
      return NextResponse.json({ error: "氣象資料庫暫時無法讀寫，請稍後重試。", code: "WEATHER_STORAGE_UNAVAILABLE" }, { status: 503 });
    }
    return NextResponse.json({ source: "cwa-live", storage: "sqlite", total: Object.keys(stored).length, warnings, data: county ? stored[county] : stored }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "暫時無法取得中央氣象署資料，請稍後重試。" }, { status: 503 });
  }
}
