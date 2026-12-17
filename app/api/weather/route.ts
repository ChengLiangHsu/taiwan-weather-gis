import { NextRequest, NextResponse } from "next/server";
import { fetchCWAWeekForecast, fetchCWA36hForecast, fetchCWASunriseSunset } from "@/lib/cwa/client";
import { normalizeCWAWeekLocation, normalizeCWALocation } from "@/lib/cwa/normalize";
import { CountyWeather } from "@/lib/cwa/types";
import { saveAndReadOfficialWeather, type ForecastDataset } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// 每個 IP 每分鐘最多 60 次；超過回 429，不回傳舊資料。
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 60;
const MAX_TRACKED_IPS = 10_000;
const hits = new Map<string, number[]>();

function isRateLimited(ip: string, now: number) {
  if (hits.size > MAX_TRACKED_IPS) hits.clear();
  const recent = (hits.get(ip) ?? []).filter(time => now - time < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_REQUESTS_PER_WINDOW;
}

function clientIp(req: NextRequest) {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}

type Snapshot = { stored: Record<string, CountyWeather>; warnings: string[] };
class StorageError extends Error {}

// 同一時間的多個請求共用同一次官方同步與 SQLite 寫入；同步結束後即釋放，不保留快取。
let inflight: Promise<Snapshot> | null = null;
function refreshOfficialWeather(): Promise<Snapshot> {
  inflight ??= syncOfficialWeather().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function syncOfficialWeather(): Promise<Snapshot> {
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
  try {
    const stored = saveAndReadOfficialWeather(weatherMap, dataset, sun.status === "fulfilled" ? "A-B0062-001" : null);
    return { stored, warnings };
  } catch (error) {
    throw new StorageError(error instanceof Error ? error.message : "storage failed");
  }
}

export async function GET(req: NextRequest) {
  if (isRateLimited(clientIp(req), Date.now())) {
    return NextResponse.json({ error: "請求過於頻繁，請稍後再試。" }, { status: 429, headers: { "Retry-After": "60" } });
  }
  const county = req.nextUrl.searchParams.get("county")?.replace("台", "臺");
  let snapshot: Snapshot;
  try {
    snapshot = await refreshOfficialWeather();
  } catch (error) {
    if (error instanceof StorageError) {
      console.error("[weather] SQLite 寫入失敗:", error.message);
      return NextResponse.json({ error: "氣象資料庫暫時無法讀寫，請稍後重試。", code: "WEATHER_STORAGE_UNAVAILABLE" }, { status: 503 });
    }
    console.error("[weather] 官方資料取得失敗:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "暫時無法取得中央氣象署資料，請稍後重試。" }, { status: 503 });
  }
  const { stored, warnings } = snapshot;
  if (county && !Object.hasOwn(stored, county)) return NextResponse.json({ error: "查無此縣市預報" }, { status: 404 });
  return NextResponse.json({ source: "cwa-live", storage: "sqlite", total: Object.keys(stored).length, warnings, data: county ? stored[county] : stored }, { headers: { "Cache-Control": "no-store" } });
}
