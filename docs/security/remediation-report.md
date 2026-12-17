# 資安修補報告：taiwan-weather-gis

## 摘要
- 依據既有審查報告 `security-review-report.md`，修補分支 `security/remediation-2026`。
- 已修補：F-01（速率限制＋併發共用同步）、F-02（原型鍵 404）、F-03（安全標頭）、F-04（錯誤日誌）、F-06（寫入競爭，部分緩解）、F-07（地圖 HTML 跳脫）。
- 未修改：F-05、F-08、F-09、F-10，理由見「接受的風險」。
- 驗證：`npm test` 26/26 通過；`tsc --noEmit` 通過；`npm run build` 成功。
- 設計取捨：不新增會回傳舊資料的快取。原因是既有測試與程式註解明定「官方失敗不得使用 SQLite 舊資料」（`tests/sqlite.test.mjs` 的「官方失敗即使 SQLite 有舊資料也回傳 503」），因此改用速率限制與併發合併。

## 修補總覽
| ID | 原等級 | 狀態 | 修補方式 | 主要檔案 |
|---|---|---|---|---|
| F-01 | Medium | 已修補 | 每 IP 每分鐘 60 次限制（回 429）；併發請求共用同一次上游同步 | `app/api/weather/route.ts` |
| F-02 | Low | 已修補 | `Object.hasOwn` 取代普通物件查找 | `app/api/weather/route.ts` |
| F-03 | Low | 已修補 | `next.config.mjs` 加入 `headers()` | `next.config.mjs` |
| F-04 | Low | 已修補 | 錯誤路徑以 `console.error` 記錄訊息（不含 URL 與金鑰） | `app/api/weather/route.ts` |
| F-05 | Low | 接受 | CWA 介面要求查詢字串授權，未改動 | `lib/cwa/client.ts` |
| F-06 | Low | 部分緩解 | 併發請求合併為一次寫入交易，減少鎖競爭 | `app/api/weather/route.ts` |
| F-07 | Info | 已修補（縱深防禦） | 地圖標記插入值經 `escapeHTML` 跳脫 | `components/TaiwanMap.tsx`、`lib/weather-display.ts` |
| F-08 | Info | 接受 | 健康檢查僅回傳服務名稱與時間戳 | `app/api/health/route.ts` |
| F-09 | Info | 接受（合規提醒） | 需由維運者決定是否改用其他瓦片來源 | `components/TaiwanMap.tsx` |
| F-10 | Info | 接受 | 路徑由部署者設定，非使用者輸入 | `lib/db.ts` |

## 逐項修補詳情

### F-01 ｜ 無速率限制，請求放大（Medium）
**修補前**（`app/api/weather/route.ts`）：每個請求都直接呼叫 CWA 並寫入 SQLite，沒有任何限制。
```ts
export async function GET(req: NextRequest) {
  const county = req.nextUrl.searchParams.get("county")?.replace("台", "臺");
  try {
    // 每次先取得官方資料，再經 SQLite 寫入、讀回；不沿用任何舊快取。
    const [week, sun] = await Promise.allSettled([fetchCWAWeekForecast(), fetchCWASunriseSunset()]);
```
**修補後**：
```ts
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 60;
function isRateLimited(ip: string, now: number) { /* 滑動視窗，超過即 true */ }

let inflight: Promise<Snapshot> | null = null;
function refreshOfficialWeather(): Promise<Snapshot> {
  inflight ??= syncOfficialWeather().finally(() => { inflight = null; });
  return inflight;
}

export async function GET(req: NextRequest) {
  if (isRateLimited(clientIp(req), Date.now())) {
    return NextResponse.json({ error: "請求過於頻繁，請稍後再試。" }, { status: 429, headers: { "Retry-After": "60" } });
  }
  // ...
  snapshot = await refreshOfficialWeather();
```
**修補方式**：
1. 每 IP 滑動視窗限制，超過回 429 與 `Retry-After`，不回傳任何舊資料。
2. 同一時間的多個請求共用同一個 `Promise`，只執行一次 CWA 同步與一次 SQLite 寫入；結束後立即釋放，不保留快取。

**驗證**：新增測試「併發請求共用同一次官方同步與寫入」（5 個併發請求，CWA 只被呼叫 1 次）與「同一 IP 超過每分鐘上限回 429」（第 61 次回 429）。

### F-02 ｜ 原型鍵繞過 404（Low）
**修補前**（`route.ts` 原第 36 行）：
```ts
if (county && !weatherMap[county]) return NextResponse.json({ error: "查無此縣市預報" }, { status: 404 });
```
**修補後**：
```ts
if (county && !Object.hasOwn(stored, county)) return NextResponse.json({ error: "查無此縣市預報" }, { status: 404 });
```
**修補方式**：改用 `Object.hasOwn`，只承認物件自身的鍵，不包含 `constructor`、`toString`、`__proto__` 等繼承屬性。
**驗證**：新增測試「county 使用原型屬性名（如 constructor）回 404」。

### F-03 ｜ 缺少安全標頭（Low）
**修補前**（`next.config.mjs`）：
```js
const nextConfig = {
  reactStrictMode: true,
};
```
**修補後**：
```js
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    ] }];
  },
};
```
**修補方式**：加入防點擊劫持、防 MIME 嗅探、參照來源與 HSTS。CSP 未加入，因為專案使用 Google 瓦片、Google 字型與 Leaflet 內嵌樣式，直接啟用嚴格 CSP 會破壞頁面，需另行規劃。
**驗證**：`npm run build` 成功；標頭內容為靜態設定，未在執行期以 `curl -I` 確認（見限制）。

### F-04 ｜ 錯誤被吞掉、無日誌（Low）
**修補前**：
```ts
} catch {
  return NextResponse.json({ error: "氣象資料庫暫時無法讀寫，請稍後重試。", code: "WEATHER_STORAGE_UNAVAILABLE" }, { status: 503 });
}
// ...
} catch {
  return NextResponse.json({ error: "暫時無法取得中央氣象署資料，請稍後重試。" }, { status: 503 });
}
```
**修補後**：
```ts
console.error("[weather] SQLite 寫入失敗:", error.message);
// ...
console.error("[weather] 官方資料取得失敗:", error instanceof Error ? error.message : "unknown error");
```
**修補方式**：只記錄 `error.message`。`client.ts` 的錯誤訊息只含資料集編號與 HTTP 狀態碼，不含 URL 或金鑰；對外回應維持泛化訊息。

### F-06 ｜ SQLite 寫入交易競爭（Low，部分緩解）
**修補前**：每個請求各自開啟 `BEGIN IMMEDIATE` 寫入交易，併發時互相等待鎖。
**修補後**：併發請求共用同一次同步，因此同一時間只會有一個寫入交易（見 F-01）。
**限制**：不同時間的請求仍各自寫入一次；在每 IP 限制下，寫入頻率已大幅下降，但未完全消除。`busy_timeout` 仍維持 5 秒。
**驗證**：由「併發請求共用同一次同步」測試間接確認上游呼叫次數；寫入次數未另行計數。

### F-07 ｜ 地圖 `divIcon` 字串範本（Info，縱深防禦）
**修補前**（`components/TaiwanMap.tsx`）：
```ts
<span style="font-size: 12px; white-space: nowrap;">${county.shortName}</span>
<span style="...">${temp}</span>
```
**修補後**：
```ts
<span style="font-size: 12px; white-space: nowrap;">${escapeHTML(county.shortName)}</span>
<span style="...">${escapeHTML(temp)}</span>
```
新增 `lib/weather-display.ts` 的 `escapeHTML`，跳脫 `& < > " '`。
**驗證**：新增測試「地圖標記插入的文字會跳脫 HTML 特殊字元」。

## 接受的風險（未修改）
- **F-05 金鑰放在查詢字串**：CWA 開放資料介面以 `Authorization` 查詢參數授權，本專案無法單方面改為標頭。維運者應確認部署平台的請求日誌不記錄完整 URL。
- **F-08 健康檢查揭露服務名稱**：資訊量極低，移除收益也很小。
- **F-09 第三方瓦片與字型**：屬隱私與使用條款問題，需由維運者決定是否更換來源或告知使用者，不是程式碼修補可解決的問題。
- **F-10 `WEATHER_DB_PATH`**：只有部署者能設定，不屬於使用者輸入。

## 測試結果
| 指令 | 結果 |
|---|---|
| `npm test` | 26 項全部通過（含 4 項本次新增：原型鍵 404、併發合併、429 速率限制、HTML 跳脫） |
| `npx tsc --noEmit` | 通過 |
| `npm run build` | 成功 |

## 限制與注意事項
- **未做執行期驗證**：先前的本機執行期測試被權限層拒絕，本次修補未重複該類測試。以上結果來自單元測試與建置，非實際 HTTP 流量。
- **速率限制是每個實例獨立的記憶體計數**：在 Vercel 等多實例環境下，全站上限會高於 60 次／分鐘。若需要嚴格限制，應改用共享儲存（例如 Redis）或平台層級的 WAF 規則。
- **`x-real-ip` 與 `x-forwarded-for` 的信任**：限制依賴平台設定的標頭。若部署位置不在受信任的代理後方，用戶端可偽造標頭以繞過限制。
- **CSP 未加入**：見 F-03 說明。
- **行為變更**：無效縣市現在也會寫入 SQLite（修補前會先回 404 而不寫入）。這不影響資料正確性，但寫入次數略增。
- **既有設計未改動**：官方失敗時仍回 503，不回傳 SQLite 舊資料。
