# 靜態資安審查報告：taiwan-weather-gis

## Executive Summary
- 範圍：Git 追蹤的 40 個檔案，靜態審查為主。
- 結論：未發現可直接利用的高風險漏洞。沒有發現實際金鑰外洩、SQL Injection、SSRF、DOM XSS 或已知有漏洞的相依套件。
- 主要風險集中在「公開端點缺乏速率限制，每次請求都會放大對 CWA 的呼叫與 SQLite 寫入」，以及「缺少安全標頭」。
- 限制：執行期驗證被權限層拒絕，因此所有發現的信心度以靜態證據為主，未經實際重現。GitHub 機密掃描無權限讀取（403），程式碼掃描無分析紀錄。

## 系統架構圖
```
[瀏覽器 Next.js 前端 (page.tsx)] --每 10 分鐘 / 進頁面--> [/api/weather (route.ts)]
                                                          |            |
                                       (信任邊界：公開網際網路 → 伺服器)  |
                                                          v            v
                                   [lib/cwa/client.ts] --HTTPS+金鑰--> [opendata.cwa.gov.tw]
                                                          |
                                                          v
                                   [lib/db.ts → SQLite weather.db（/tmp 於 Vercel）]
[瀏覽器] --> Google 地圖瓦片 / Google Fonts（第三方）
```
- API：`GET /api/weather?county=`、`GET /api/health`。無登入、無管理功能。
- 外部服務：CWA 開放資料（F-D0047-091、F-C0032-001、A-B0062-001）、Google 地圖瓦片、Google Fonts。
- 敏感資料：CWA_API_KEY（僅伺服器端環境變數）。無使用者個資。
- 使用者輸入：`county` 查詢參數（僅作為查找鍵與 SQL 綁定參數）。

## 安全問題統計
| 等級 | 數量 |
|---|---|
| High | 0 |
| Medium | 2 |
| Low | 4 |
| Info | 3 |

## 完整漏洞清單

### F-01 ｜ Medium ｜ 無速率限制，請求放大造成資源耗盡
- 分類：CWE-770、CWE-400；OWASP A04:2021 不安全設計。
- 位置：`app/api/weather/route.ts:12-43`；`lib/cwa/client.ts:12`。
- 證據：每個請求無條件呼叫兩支 CWA API（`fetchCWAWeekForecast`、`fetchCWASunriseSunset`），並在 `route.ts:39` 執行 `saveAndReadOfficialWeather` 寫入 SQLite；全專案未見 rate limit 或 middleware（無 `middleware.ts`）。
- 影響：攻擊者可大量請求，耗盡共用 CWA API 配額（導致全站 503），並放大伺服器寫入負載。
- 成立條件：端點公開可達（已成立）；無 CDN 或反向代理層限流。
- 修補建議：加入快取（例如依 `fetched_at` 在 N 分鐘內直接讀 DB），並在 Vercel/邊緣或 middleware 加上 IP 限流。
```ts
// 範例：距上次同步不足 10 分鐘則直接讀 SQLite，不呼叫 CWA
const fresh = readIfFresh(10 * 60_000);
if (fresh) return NextResponse.json(fresh, { headers: { "Cache-Control": "public, max-age=300" } });
```
- 驗證方法：在測試環境對 mock CWA 連續送 N 次請求，計算 upstream 呼叫數（預期每請求 2 次，修補後應趨近 0）。
- 信心：高（程式邏輯可直接讀出）；執行期重現：未完成。

### F-02 ｜ Low ｜ `county` 參數以普通物件查找，原型鍵繞過 404
- 分類：CWE-1287 / CWE-20（輸入驗證）；OWASP A04。
- 位置：`app/api/weather/route.ts:36`、`:43`；`weatherMap` 與 `stored` 皆為 `{}`。
- 證據：`if (county && !weatherMap[county]) return 404`。當 `county=constructor`，`weatherMap["constructor"]` 為 `Object` 函式（truthy），不會回 404；`stored["constructor"]` 為函式，JSON 序列化後 `data` 消失，仍回 HTTP 200。
- 影響：錯誤的縣市參數應回 404，實際回 200 且無資料；前端會把它當成「資料無效」。屬於邏輯錯誤，無資料外洩。
- 成立條件：送出 `county` 等於 `Object.prototype` 上的屬性名（如 `constructor`、`toString`、`__proto__`）。
- 修補建議：改用 `Object.hasOwn(weatherMap, county)` 或 `Map`。
```ts
if (county && !Object.hasOwn(weatherMap, county)) return NextResponse.json({ error: "查無此縣市預報" }, { status: 404 });
```
- 驗證方法：`curl "/api/weather?county=constructor"` 預期修補後回 404。
- 信心：中（JavaScript 語意確定；執行期只觀察到一次 200，且對照組因編碼問題回 400，未能乾淨重現）。

### F-03 ｜ Low ｜ 缺少安全標頭（CSP、X-Frame-Options、HSTS 等）
- 分類：CWE-693；OWASP A05:2021 安全設定錯誤。
- 位置：`next.config.mjs:1-6`（僅 `reactStrictMode`）；`app/layout.tsx:1-33`；無 `middleware.ts`、無 `vercel.json`。
- 影響：頁面可被 iframe 嵌入（點擊劫持）；無 CSP 作為 XSS 的縱深防禦；無 HSTS。
- 修補建議：在 `next.config.mjs` 的 `headers()` 設定 `X-Frame-Options: DENY`、`frame-ancestors 'none'`、`Strict-Transport-Security`、`X-Content-Type-Options: nosniff`，並以 CSP 限制 `img-src`/`style-src` 為 Google 網域。
```js
async headers() {
  return [{ source: "/(.*)", headers: [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  ] }];
},
```
- 驗證方法：`curl -I` 檢查回應標頭；或以瀏覽器開發者工具確認。
- 信心：高。

### F-04 ｜ Low ｜ 錯誤處理吞掉例外，且完全沒有日誌
- 分類：CWE-390、CWE-778；OWASP A09:2021 記錄與監控不足。
- 位置：`app/api/weather/route.ts:40`（`catch {}`）、`:44`（`catch {}`）；`lib/cwa/client.ts:13,15`。
- 影響：CWA 失敗或 SQLite 鎖定時，維運人員無從得知原因；錯誤回應本身已泛化，未洩漏內部細節（這是正面的）。
- 修補建議：以 `catch (error)` 記錄 `error.name` 與 `error.message`（不含金鑰），並避免記錄完整 URL。
- 信心：高。

### F-05 ｜ Low ｜ API 金鑰以 URL 查詢字串傳遞
- 分類：CWE-598；OWASP A02:2021（機密暴露風險面）。
- 位置：`lib/cwa/client.ts:11`；`scripts/verify-weather.mjs:18`；`main.ipynb`（cell 含 `"Authorization": api_key`）。
- 影響：金鑰可能出現在代理、APM 或上游存取日誌的 URL 中。目前程式碼未記錄 URL，且 CWA 開放資料平台的既有介面要求此參數，屬平台限制。
- 修補建議：若 CWA 支援標頭授權則改用標頭；否則確保任何日誌都不記錄完整 URL。
- 驗證方法：檢查部署平台的請求日誌是否含 `Authorization=`。
- 信心：中（取決於平台日誌設定，未能檢查部署環境）。

### F-06 ｜ Low ｜ SQLite 每請求開寫入交易，併發時產生鎖競爭
- 分類：CWE-400；OWASP A04。
- 位置：`lib/db.ts:28`（`busy_timeout = 5000`）、`:38`（`BEGIN IMMEDIATE`）；每次請求都開關連線。
- 影響：大量併發時，寫入等待超過 5 秒即拋錯，前端收到 503；Vercel 上 `/tmp` 為每個實例獨立，資料不一致且不持久（屬功能問題，但也會放大拒絕服務的效果）。
- 修補建議：與 F-01 的快取合併處理；讀取路徑不應開寫入交易。
- 信心：中。

### F-07 ｜ Info ｜ 地圖 `divIcon` 以字串範本組 HTML（目前無注入）
- 分類：CWE-79（縱深防禦）；OWASP A03:2021。
- 位置：`components/TaiwanMap.tsx:206-208`（`L.divIcon({ html })`）。
- 證據：範本插入 `county.shortName`（程式內固定常數）、`temp`（`formatTemperature` 回傳的數字字串）與顏色常數。目前無使用者可控內容。
- 影響：若未來把縣市名稱、天氣描述等外部資料插入此範本，會形成 DOM XSS。
- 修補建議：改用 DOM API 建立元素，或對插入值做 HTML 跳脫。
- 信心：高（現況安全）。

### F-08 ｜ Info ｜ 健康檢查端點揭露服務名稱
- 分類：CWE-200；OWASP A05。
- 位置：`app/api/health/route.ts:5-8`。
- 影響：僅回傳服務名稱與時間戳，風險極低。
- 修補建議：可視需要移除 `service` 欄位。
- 信心：高。

### F-09 ｜ Info ｜ 第三方資源與隱私
- 分類：隱私 / 第三方資料共享。
- 位置：`components/TaiwanMap.tsx:97,141,154`（Google 地圖瓦片）；`app/layout.tsx:17-24`（Google Fonts）。
- 影響：使用者 IP 與瀏覽器資訊會送至 Google；Google 地圖瓦片的使用條款也需確認是否允許此用途（非安全漏洞，屬合規提醒）。
- 信心：高。

### F-10 ｜ Info ｜ `WEATHER_DB_PATH` 由環境變數決定路徑
- 分類：CWE-22（僅在部署者可控時）。
- 位置：`lib/db.ts:24-25`。
- 影響：僅部署者能設定，不是使用者輸入，風險低。
- 信心：高。

## 已檢查且未發現問題的項目
- **SQL Injection**：`lib/db.ts` 使用 `prepare` 與 `?` 綁定；`db.exec` 僅執行常數字串。無風險。
- **XSS（DOM）**：無 `dangerouslySetInnerHTML`、`innerHTML`、`eval`。React 自動跳脫文字；僅 F-07 為縱深防禦問題。
- **SSRF**：CWA URL 的主機與路徑固定，使用者的 `county` 不進入 URL。無風險。
- **CSRF**：端點為唯讀 GET，無狀態變更的操作者介面；未設定 CORS 標頭，跨站無法讀取回應。適用性低。
- **身分驗證與存取控制**：無登入、無管理功能，資料為公開資訊。不適用。
- **機密管理**：工作區與 `docs/`、`main.ipynb` 中未發現實際金鑰，只有變數名稱與佔位字串。`.gitignore` 已排除 `.env*` 與 `*.db`；`.vercelignore` 排除 `docs/`、`tests/`、`main.ipynb`。
- **相依套件**：`npm audit`（含與不含開發相依）皆回報 0 個已知漏洞。以 GitHub Advisory 查詢，Next.js 15.5.29 已修補所有列出的 ≤15.5.28 公告；未找到影響 leaflet 1.9.4 或 react 18.3.1 的公告。
- **既有報告**：`SECURITY-REVIEW.md` 所述的 Next.js 與 PostCSS 升級結論與目前鎖定檔一致。
- **商業邏輯**：時區處理（Asia/Taipei）與縣市名稱「台/臺」正規化一致；日出日沒僅取當日資料。

## 修補優先順序
1. **F-01**（Medium）：加入快取與速率限制，同時解決 F-06。
2. **F-03**（Low）：加入安全標頭（改動小、收益高）。
3. **F-02**（Low）：改用 `Object.hasOwn`，一行修正。
4. **F-04**（Low）：補上錯誤日誌（不記錄金鑰）。
5. **F-05、F-06、F-07**：依情境安排，F-07 於新增動態內容時必須處理。
6. **F-08、F-09、F-10**（Info）：視需要處理。

## 尚未測試的項目
- **執行期驗證全部未完成**：權限層拒絕本機執行時驗證（超出本次「靜態審查」範圍）。因此 F-01、F-02、F-06 的實際行為仍待確認。
- 一次先前的本機探測：`county=constructor`、`__proto__`、`toString` 皆回 200；但對照組「臺中市」因 URL 編碼問題回 400，未能建立乾淨對照。
- GitHub 機密掃描：權限不足（403），無法確認平台上的告警。程式碼掃描：無分析紀錄（404）。
- 本次未提供 `secret_scanning`、`parallel_validation`、`code_review` 等驗證工具，因此未執行這些自動化檢查。
- Git 歷史：目前僅能存取 1 個 commit，無法審查過去是否曾提交過金鑰。
- 部署平台設定（Vercel 環境變數、日誌保存）與實際 CWA 金鑰權限未檢查。
- `main.ipynb`、圖片與 `PLAN.md` 僅以搜尋方式檢查，未完整閱讀。
