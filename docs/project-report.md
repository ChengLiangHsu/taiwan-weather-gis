# 台灣氣象 GIS 專案成果報告

日期：2026 年 10 月 6 日

本專案將中央氣象署的縣市預報整理為互動式網站，提供縣市選擇、預報資訊、台灣地圖與一週高低溫折線圖。本機版本已完成官方資料取得、SQLite 寫入及查詢回傳；目前以此版本作為階段性成果，停止新增功能。最新 SQLite 修改尚未部署至正式網站。[1][2][3]

## 專案目的

讓使用者在同一個畫面查看不同縣市的預報，並練習 API 請求、JSON 解析、資料儲存及網頁呈現之間的整合。顯示內容是氣象預報，不是即時觀測；官方未提供的資料顯示「-」，不自行推估或填入固定數值。[1][4]

## 實作內容

| 項目 | 完成內容 |
| --- | --- |
| 官方資料取得 | 使用一週預報 `F-D0047-091`、日出日沒 `A-B0062-001`；一週資料失敗時，改取官方 36 小時預報 `F-C0032-001`。[4] |
| 資料整理 | 依預報時段對齊高低溫、降雨機率等欄位，保留官方缺值與有效的零值。[5] |
| SQLite | 在 `weather.db` 的 `official_weather` 表保存縣市、來源資料集、取得時間及預報 JSON；以縣市作為主鍵更新資料。[2] |
| 網頁介面 | 使用 Next.js、React 與 TypeScript，提供縣市選擇、今日及一週預報、攝氏與華氏切換。[6] |
| 地圖與圖表 | 使用 Leaflet 呈現縣市標記，使用 SVG 呈現一週高低溫折線圖。[7] |

## 資料處理流程

```text
瀏覽器請求 /api/weather
    → 後端取得 CWA 官方資料
    → 解析與整理預報欄位
    → SQLite 寫入 official_weather
    → SQL 查詢本次剛寫入的資料
    → 回傳 JSON
    → 網頁呈現地圖與預報
```

每次請求都重新取得官方資料，不讀取舊的 `weather_cache`。寫入及讀回置於同一筆交易中，重複同步會更新同一縣市，不增加重複列；其中一筆寫入失敗時，整批變更回復。官方預報全部取得失敗，或 SQLite 無法讀寫時，API 回傳 503，不使用舊數值補上。[2][3]

API 的 `source: "cwa-live"` 表示本次取得官方資料，`storage: "sqlite"` 表示資料已經過 SQLite 寫入及讀回。資料庫中的 `fetched_at` 是程式取得資料的時間，不是氣象署發布時間。[1][3]

## 驗證結果

2026 年 10 月 6 日的本機核對紀錄如下；此結果代表該次資料與版本，不保證後續每次執行均相同。[8]

| 檢查 | 結果 |
| --- | --- |
| 官方資料比對 | 22 縣市、1,584 項比較，差異為 0。 |
| SQLite 落盤 | `official_weather` 保存 22 筆縣市資料，來源為官方資料集。 |
| 缺值處理 | 22 縣市的未串接 AQI 皆為 `null`，未填入固定 AQI。 |
| 自動化測試 | 本次開發階段逐項執行 15 項氣象測試及 7 項 SQLite 測試，全部通過。[9] |
| 型別與建置 | 本次開發階段 TypeScript 型別檢查與 Next.js 建置通過。 |

測試包含缺值、時段對齊、舊快取隔離、重複更新、交易回復及錯誤回應。測試用的合成資料寫入獨立的暫存資料庫，不供網站顯示。[9]

## 與工作流範例的差異

本成果採用 Next.js 與 Leaflet；Notebook 保留 Python、Pandas、SQLite 及 Streamlit 的實作與歷史輸出。兩者是不同的呈現方式，不能將現行網站宣稱為 Streamlit／Folium 版本。[10]

目前尚未完成日期切換地圖；網站以預報卡片與折線圖呈現，沒有範例中的完整一週資料表。SQLite 也採用 `official_weather`，與範例的 `TemperatureForecasts` 欄位結構不同。最新修改尚未提交、推送及部署，因此本報告的 SQLite 成果以本機版本為準。[2][10]

## 成果畫面待補

目前尚未附上新版截圖。繳交前應補入本機實際畫面，並保留縣市名稱及日期，避免把舊版圖片當成最新成果。

- 圖一：今日預報與台灣互動地圖。
- 圖二：同一縣市的一週預報與高低溫折線圖。

## 學習心得草稿

以下為依本專案內容整理的第一人稱草稿，請作者依實際參與及理解程度修改後再使用。

這次專案讓我注意到，取得 API 資料之後，還需要確認欄位、日期與預報時段是否對應。例如，降雨機率的缺值不能當成 0%，否則畫面雖然有數字，表達的意思卻會錯誤。

SQLite 的整合也讓我更清楚資料流的重要性。專案裡有資料庫檔案，並不代表網站真的有使用它；必須確認 API 會寫入資料，並且從 SQL 查詢結果產生回應。本次也將舊快取與新的官方資料分開，避免沿用先前不正確的數值。

開發過程使用 AI 協助檢查程式、修正問題與整理驗證結果，但功能是否完成，仍需要對照實際程式與執行紀錄。目前我選擇保留已完成的功能，清楚記錄日期切換地圖等未完成項目，作為本階段的成果範圍。

## 繳交前確認

- 填寫課程要求的姓名、學號與班級，並確認心得符合個人實際經驗。
- 補上新版畫面；若交付線上網址，需先確認該網站已更新至本次版本。
- 處理 Notebook 中已提交的 API 金鑰，避免將有效金鑰留在繳交內容或公開版本中。[10]

## 參考資料

以下程式與紀錄路徑均相對於專案根目錄。連結以本機專案檔案為準；若只繳交本報告，請一併附上對應原始碼與驗證 JSON。

1. [README.md](../README.md)：功能、執行方式與資料處理規則。
2. [lib/db.ts](../lib/db.ts)：SQLite 新表、寫入、查詢與交易。
3. [app/api/weather/route.ts](../app/api/weather/route.ts)：官方資料與 SQLite 整合流程。
4. [lib/cwa/client.ts](../lib/cwa/client.ts)：CWA API 請求與資料集。
5. [lib/cwa/normalize.ts](../lib/cwa/normalize.ts)：預報時段及缺值處理。
6. [app/page.tsx](../app/page.tsx)、[components/Navbar.tsx](../components/Navbar.tsx)：頁面與選單。
7. [components/TaiwanMap.tsx](../components/TaiwanMap.tsx)、[components/WeeklyForecast.tsx](../components/WeeklyForecast.tsx)：地圖與圖表。
8. [docs/weather-verification-sqlite-local.json](weather-verification-sqlite-local.json)：2026 年 10 月 6 日 08:44 台灣時間的本機官方比對與 SQLite 紀錄。
9. [tests/weather.test.mjs](../tests/weather.test.mjs)、[tests/sqlite.test.mjs](../tests/sqlite.test.mjs)：氣象及 SQLite 測試。
10. [docs/workflow-audit-2026-10-06.md](workflow-audit-2026-10-06.md)、[main.ipynb](../main.ipynb)：工作流核對及 Notebook 實作；核對報告開頭另有 SQLite 修復後的更新說明。
