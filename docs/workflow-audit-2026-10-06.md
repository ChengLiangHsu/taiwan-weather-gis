# 台灣氣象專案工作流核對報告

核對日期：2026 年 10 月 6 日。對照來源：[作業工作流範例.png](../作業工作流範例.png)。

後續更新：同日依要求恢復網站 SQLite 讀寫，流程為 CWA → 新表 `official_weather` → SQL 查詢 → 網站；舊 `weather_cache` 不再讀取。22 項測試、型別檢查與建置通過，本機實際寫入 22 縣市，1,584 項官方比對零差異（[驗證紀錄](weather-verification-sqlite-local.json)）。下文保留修改前的核對結果，其中步驟 8、12 及 SQLite 未串接的結論已由本次更新補足；仍非 Notebook 的 `TemperatureForecasts` 結構，也未部署正式站。

**結論：目前不能確認 24 個步驟全部執行完成。** Notebook 保留 Python、SQLite、Pandas 與 Streamlit 的實作和歷史輸出；現行網站則使用 Next.js 與 Leaflet，直接取得 CWA 資料。日期切換地圖、學習回顧等項目仍缺少實作或紀錄；現行網站也沒有串接 SQLite 讀取流程。[1][2][3][4]

本報告只核對與記錄，不補做課程、不修改功能、不提交或部署。以下「有紀錄」指檔案保存了程式及輸出，不代表本次重新執行成功；「有實作」指已查閱程式，不代表已完成瀏覽器操作驗收。

| 步驟 | 範例要求 | 核對結果與證據 |
| --- | --- | --- |
| 1 | 課程介紹 | **部分有文件**：PLAN 說明專案目標、範圍與分階段計畫；無法由此確認已完成課程介紹或學習地圖。[2] |
| 2 | 台灣的天氣與生活 | **部分有文件**：Notebook 以單車景點預報為情境；未見獨立的氣象影響生活、資料驅動決策與智慧應用案例整理。[1，第 2–3 格] |
| 3 | CWA Open Data 平台 | **部分有證據**：有資料集選擇、金鑰認證程式與歷史資料輸出；沒有帳號註冊過程紀錄，不能宣稱三個子步驟均已核實。[1，第 7、10 格][3] |
| 4 | API 資料取得 | **有歷史紀錄及現行實作**：Notebook 使用 `requests.get()` 與 `response.json()`；現行後端使用 `fetch()` 取得一週、36 小時及日出日沒資料。[1，第 7 格][3] |
| 5 | JSON 資料結構解析 | **有歷史紀錄及現行實作**：Notebook 解析 `cwaopendata → Dataset → Locations → Location`；現行程式依不同資料集解析對應結構。[1，第 10 格][3][5] |
| 6 | 提取最高最低氣溫 | **有歷史紀錄及現行實作**：Notebook 留有逐地點、日期、日夜高低溫輸出；現行正規化程式亦提取最高與最低溫。[1，第 10 格][5] |
| 7 | 資料整理與預覽 | **有歷史紀錄，順序不同**：有 Pandas DataFrame 預覽，但發生在 SQL 查詢之後，非範例的入庫前整理預覽。[1，第 15–16 格] |
| 8 | 建立 SQLite 資料庫 | **有歷史紀錄**：Notebook 有建表、插入、提交及後續查詢輸出。本機另有 `weather.db`，但它是縣市 JSON 快取，不是 Notebook 的 `data.db`。[1，第 13–16 格][6] |
| 9 | TemperatureForecasts 資料表設計 | **有實作，欄位有差異**：Notebook 使用 `id, regionName, date, ampm, maxt, mint`；範例為 `dataDate` 與 REAL 溫度，實作改用 `date`、INT 並新增日夜欄位。是否接受差異須依作業規定確認。[1，第 13 格] |
| 10 | SQL 查詢資料驗證 | **有歷史紀錄**：`SELECT DISTINCT` 輸出 118 個地點；單一地點查詢輸出 14 筆日夜資料。本次未重跑該 Colab 資料庫。[1，第 15–16 格] |
| 11 | Streamlit 入門 | **有部分執行紀錄**：保留套件安裝、應用程式產生與啟動指令、通道紀錄；未見獨立 Hello World 範例，通道建立也不能單獨證明頁面正常。[1，第 5、20、22 格] |
| 12 | 從資料庫讀取資料 | **Notebook 有實作及查詢輸出；現行網站未串接**：Streamlit 程式使用 `pd.read_sql_query()`；目前 `/api/weather` 直接讀取 CWA，未呼叫 `lib/db.ts`。[1，第 16、20 格][4][6] |
| 13 | 下拉選單選擇地區 | **有實作**：Streamlit 有 `st.selectbox()`；Next.js 有縣市選單。Notebook 選單選的是景點，現行網站選的是縣市，均非範例的北中南分區。[1，第 20 格][7] |
| 14 | 繪製高低溫折線圖 | **有實作**：Streamlit 使用 Plotly 折線圖；現行網站使用 SVG 呈現一週高低溫。未在本次以瀏覽器操作確認。[1，第 20 格][8] |
| 15 | 顯示資料表格 | **Notebook 有實作**：有 `st.dataframe()`；現行網站以每日卡片與折線圖呈現，沒有同樣的完整資料表。[1，第 20 格][8] |
| 16 | 整合 Web App 介面 | **有實作及歷史成果證據**：Streamlit 原始碼整合選區、SQL、圖與表；Next.js 整合預報和地圖，另有舊展示圖及既有 API 核對報告。本次未重做端到端驗收。[1，第 20 格][9][10][11] |
| 17 | Folium 與 Streamlit 台灣地圖 | **替代實作，非原樣完成**：現行地圖使用 Leaflet；未找到 Folium 與 Streamlit 地圖整合。標記顯示預報平均溫度，顏色依降雨機率設定，也與範例按溫度著色不同。[12] |
| 18 | 選擇日期顯示地圖 | **未找到實作**：地圖取用 `current.temp`，介面可切縣市與底圖，未見日期選擇狀態、日期控制項或按日期取值。[9][12] |
| 19 | 完整成果展示 | **有歷史展示，尚缺本次完整驗收**：有展示圖片、網站網址與本機／正式站 API 核對 JSON；展示圖包含 AQI 等舊內容，與現行 README 不一致，不能當成最新版證明。[10][11][13] |
| 20 | 程式碼品質與優化 | **部分完成**：現行程式有分模組、錯誤回應、缺值處理與測試；Notebook 仍有金鑰寫死、關閉憑證驗證，以及刪表重建等問題，詳見下方。[1][3][4][5][14] |
| 21 | 專案上傳 GitHub | **有本機版本控制證據，最新修改未提交**：已設定 GitHub remote，本機 `main` 與本機保存的 `origin/main` 同指向 `d892f95`；核對前有 27 筆狀態項目。本次未連線確認遠端，因此不能聲稱目前完整工作區已推送。[15] |
| 22 | 延伸應用與想法 | **部分規劃**：PLAN 提到濕度、降雨及圖層等擴充；未找到範例所列 Line Bot、旅遊建議、農業防災或 AI 分析的專門整理。這些是延伸題目，不應直接當作全部必做功能。[2] |
| 23 | 回顧與重點整理 | **缺少學習回顧**：README 有執行與核對方法，但未見針對 API、JSON、SQLite、Streamlit、AI 協作的個人學習整理；本報告不能代替作者的心得。[13] |
| 24 | 下一步繼續探索 | **部分規劃**：PLAN 有後續階段，但多項勾選尚未更新；未見對更多公開 API、AI 輔助開發、自主專案的獨立下一步整理。[2] |

## 本次驗證範圍

| 檢查 | 實際結果 | 證據限制 |
| --- | --- | --- |
| 現有測試 | `npm test` 結束碼 0；runner 回報 1 個測試檔通過、0 失敗 | 原始碼含 15 個 `test()` 宣告；本次輸出僅列檔案層級，故不宣稱 15 項逐項回報通過。測試使用合成資料、mock 與靜態 HTML。[14] |
| 型別檢查 | `./node_modules/.bin/tsc --noEmit --incremental false` 結束碼 0 | 不等於建置成功或瀏覽器互動成功。 |
| SQLite 唯讀查詢 | `weather.db` 只有 `weather_cache` 資料表，22 筆；儲存時間為 2026-10-05 08:37:18 台灣時間 | 使用 `mode=ro` 查詢；未寫入資料庫，未驗證 Notebook 外部的 `data.db`。 |
| 歷史官方資料核對 | 兩份 JSON 各記錄 22 縣市、1,584 次比較、差異陣列為空 | 本機紀錄為 10 月 5 日 10:53，正式站為 11:22，均為台灣時間；本次未重跑，且報告未記錄對應 commit。[11] |
| 執行環境 | 本次 Node.js 為 `v18.19.1` | README 要求 Node.js 22+；目前測試成功不證明 `node:sqlite` 能在此環境運作。[6][13] |

本次未執行正式建置、即時 CWA 比對、GitHub 遠端同步查詢、瀏覽器操作或 Colab／Streamlit 重跑。Notebook 所有程式格的 `execution_count` 都是空值；保留的輸出僅作歷史佐證，無法證明完整執行順序。

## 應優先處理的差異

1. **先處理 Notebook 金鑰。** 已確認 Notebook 受 Git 追蹤，且目前 HEAD 版本仍含金鑰字串；報告不重現內容，也未測試其有效性。建議由您撤銷或輪替該金鑰，再改用環境變數；單純修改目前檔案不會移除 Git 歷史中的字串。[1，第 7 格][15]
2. **修正 Notebook 的請求與入庫方式。** 移除 `verify=False`；將先刪表再重建改為保留資料並以唯一鍵更新。現有方式雖避免累積重複列，會刪除既有歷史，不等於非破壞性的去重入庫。[1，第 7、13 格]
3. **補日期切換地圖，釐清技術替代是否符合要求。** 若作業要求指定技術，需有可執行的 Streamlit／Folium 與 SQLite 整合成果；若允許 Next.js／Leaflet，應清楚說明替代關係，仍需補日期互動。Notebook 的表格實作不代表目前網站已提供表格。[1，第 20 格][4][8][12]
4. **補交付證據。** 更新展示截圖、整理個人學習回顧與下一步；功能確認後再提交及推送目前修改，保存與版本對應的驗證紀錄。[2][10][11][15]

以上均為待辦建議，本次沒有執行金鑰輪替、功能修改、刪表或 Git 推送。

## 參考與定位

Notebook 格數自 1 起算，包含 Markdown 格；連結開啟後可依格數及函式名稱定位。

- [1] [main.ipynb](../main.ipynb)：第 7 格 API 請求；第 10 格解析；第 13 格建表；第 15–16 格查詢；第 20 格 Streamlit；第 22 格啟動紀錄。
- [2] [PLAN.md](../PLAN.md)：專案目標、技術選型及分階段計畫；規劃本身不是執行證明。
- [3] [lib/cwa/client.ts](../lib/cwa/client.ts)：第 7–40 行，官方資料請求及 JSON 解析。
- [4] [app/api/weather/route.ts](../app/api/weather/route.ts)：第 9–36 行，現行 API 路徑與錯誤處理。
- [5] [lib/cwa/normalize.ts](../lib/cwa/normalize.ts)：第 44–111 行，時段對齊、溫度提取及缺值處理。
- [6] [lib/db.ts](../lib/db.ts)：第 15–115 行，SQLite 快取建表、更新與查詢；本次另唯讀檢查專案根目錄 `weather.db`。
- [7] [components/Navbar.tsx](../components/Navbar.tsx)：縣市選單與選取事件。
- [8] [components/WeeklyForecast.tsx](../components/WeeklyForecast.tsx)：每日卡片及 SVG 高低溫折線圖。
- [9] [app/page.tsx](../app/page.tsx)：第 28–60 行，狀態與資料同步；第 108–135 行，預報及地圖整合。
- [10] [docs/images/demo.png](images/demo.png)：既有展示圖，僅作歷史介面佐證。
- [11] [本機核對紀錄](weather-verification-local.json)、[正式站核對紀錄](weather-verification-production.json)；對應工具為 [scripts/verify-weather.mjs](../scripts/verify-weather.mjs)。
- [12] [components/TaiwanMap.tsx](../components/TaiwanMap.tsx)：第 53–73 行，底圖狀態、平均溫度與降雨配色；第 174–232 行，標記更新。
- [13] [README.md](../README.md)：資料來源、現行功能限制、網站網址與執行要求。
- [14] [tests/weather.test.mjs](../tests/weather.test.mjs)、[tests/load-ts.mjs](../tests/load-ts.mjs)：合成資料、mock、正規化及畫面輸出測試。
- [15] 本次本機 Git 檢查：`git status --short`、`git remote -v`、`git branch -vv`、`git rev-list --left-right --count HEAD...refs/remotes/origin/main`；remote 為 `https://github.com/ChengLiangHsu/taiwan-weather-gis.git`，比較結果為 `0 0`，僅代表本機追蹤參照。
