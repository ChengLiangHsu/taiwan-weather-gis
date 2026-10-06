import path from "node:path";
import type { CountyWeather } from "./cwa/types";

export type ForecastDataset = "F-D0047-091" | "F-C0032-001";

// 專案仍使用 @types/node 20；只宣告實際用到的 node:sqlite 介面。
interface Statement {
  run(...values: (string | null)[]): unknown;
  get(...values: string[]): { data_json: string } | undefined;
}
interface Database {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  close(): void;
}

/** 僅供官方同步流程呼叫。每次寫入後讀回本次縣市，不讀取舊快取或補用舊列。 */
export function saveAndReadOfficialWeather(
  weather: Record<string, CountyWeather>,
  dataset: ForecastDataset,
  sunDataset: "A-B0062-001" | null,
): Record<string, CountyWeather> {
  const { DatabaseSync } = require("node:sqlite") as { DatabaseSync: new (filename: string) => Database };
  const filename = process.env.WEATHER_DB_PATH || (process.env.VERCEL ? "/tmp/taiwan-weather.db" : "weather.db");
  const db = new DatabaseSync(path.resolve(filename));
  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS official_weather (
        county TEXT PRIMARY KEY,
        forecast_dataset TEXT NOT NULL CHECK (forecast_dataset IN ('F-D0047-091', 'F-C0032-001')),
        sun_dataset TEXT CHECK (sun_dataset IS NULL OR sun_dataset = 'A-B0062-001'),
        fetched_at TEXT NOT NULL,
        data_json TEXT NOT NULL CHECK (json_valid(data_json))
      );
    `);
    // 舊 weather_cache 不搬移、不讀取。整批交易避免出現部分更新的預報。
    db.exec("BEGIN IMMEDIATE");
    try {
      const save = db.prepare(`
        INSERT INTO official_weather (county, forecast_dataset, sun_dataset, fetched_at, data_json)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(county) DO UPDATE SET
          forecast_dataset = excluded.forecast_dataset,
          sun_dataset = excluded.sun_dataset,
          fetched_at = excluded.fetched_at,
          data_json = excluded.data_json
      `);
      const read = db.prepare("SELECT data_json FROM official_weather WHERE county = ?");
      const result: Record<string, CountyWeather> = {};
      for (const [county, data] of Object.entries(weather)) {
        save.run(county, dataset, sunDataset, data.updatedAt, JSON.stringify(data));
        const row = read.get(county);
        if (!row) throw new Error("SQLite weather readback failed");
        result[county] = JSON.parse(row.data_json) as CountyWeather;
      }
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
}
