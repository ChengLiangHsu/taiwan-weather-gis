# 台灣氣象 GIS 平台

中央氣象署縣市天氣預報與互動地圖。

![台灣氣象 GIS 平台成果展示](docs/images/demo.png)

- 網站：https://taiwan-weather-gis.vercel.app
- 主要來源：[一週預報 F-D0047-091](https://opendata.cwa.gov.tw/dataset/forecast/F-D0047-091)、[日出日沒 A-B0062-001](https://opendata.cwa.gov.tw/dataset/astronomy/A-B0062-001)。
- 一週資料無法取得時，使用 F-C0032-001 的 36 小時預報；不推估一週數值。
- 地圖與主卡顯示「預報平均溫度」，非即時觀測；體感顯示官方最低～最高範圍。
- 舒適度顯示最低～最高描述；一週降雨分白天／夜間顯示。官方缺值一律顯示「-」，不代表 0%。
- AQI 與官方生活建議尚未串接，顯示「-」。缺天氣描述時不預設晴天或多雲圖示；缺白天／夜間溫度時不挪用其他時段。
- 頁面每 10 分鐘重新同步；API 每次取得官方資料，寫入 SQLite 後再查詢回傳。官方資料更新時間與官網可能短暫有落差。
- SQLite 使用新表 `official_weather`，記錄縣市、官方資料集、取得時間及完整 JSON；不讀取或搬移舊 `weather_cache`。缺值保持 `null`，畫面顯示「-」。
- 每次回應只讀取本次剛寫入的縣市，使用 upsert 避免重複。官方失敗或資料庫讀寫失敗均回傳 503，不拿舊資料補值，也不偷偷退回記憶體儲存。

## 本機執行

專案部署版本固定為 Node.js 24.x；內建 SQLite 至少需要 Node.js 22.13+。安裝依賴並設定 `.env`，啟動、建置及測試前會檢查 SQLite 是否可用（[Node.js 文件](https://nodejs.org/api/sqlite.html)）：

```sh
npm install
```

```env
CWA_API_KEY=您的氣象署金鑰
# 選填，預設為專案根目錄的 weather.db；父目錄必須已存在
WEATHER_DB_PATH=./weather.db
```

也支援舊名稱 `CWAKey`；金鑰僅在伺服器使用。

```sh
npm run dev
npm test
npm run build
npm start
```

## 核對官網

先啟動網站，再執行：

```sh
npm run verify:weather -- http://localhost:3000
```

核對 22 縣市的官網一週圖表、36 小時表格，以及官方 API 降雨、平均溫度、體感範圍、UV、日出日沒。
預設報告寫入 `/tmp/weather-sync-verification.json`；可用 `WEATHER_REPORT_PATH` 指定。
有差異或上游失敗時命令會回傳非零狀態，不將模擬值當成驗證成功。

API 回應的 `source: "cwa-live"` 表示本次取得官方資料，`storage: "sqlite"` 表示已經 SQLite 寫入及讀回。SQLite 的 `fetched_at` 是本程式取得時間，不是氣象署發布時間。資料表保留各縣市最近一次成功同步的結果，但 API 不會將上次的列當作本次資料。

## Vercel

此專案包含動態 `/api/weather`，不能部署至純靜態 GitHub Pages。
Vercel 未設定 `WEATHER_DB_PATH` 時使用 `/tmp/taiwan-weather.db`，僅供函式暫存，不保證跨執行個體或重新部署後保存。需長期保存資料時，應部署於有持久磁碟的環境或另接持久資料庫（[Vercel 的 SQLite 限制](https://vercel.com/kb/guide/is-sqlite-supported-in-vercel)）。此修改尚未部署驗證。
在既有 Vercel 專案的 Production 環境設定 `CWA_API_KEY`，然後執行：

```sh
vercel link
vercel deploy --prod
npm run verify:weather -- https://taiwan-weather-gis.vercel.app
```

請勿將 `.env` 或金鑰提交至 Git。
