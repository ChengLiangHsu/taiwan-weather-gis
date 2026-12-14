# 資安檢查與修復報告

## 摘要

已更新有已知安全公告的套件，並檢查安裝結果；這份報告不代表已完成整個專案的逐檔資安檢查，也不能保證沒有其他漏洞。

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | package-lock.json | 原版 961 | Next.js 14.2.35 自行託管時可能因 WebSocket 升級請求被用來存取內部服務；已升級至 15.5.29 | 9/10 |
| 2 | 🟠 HIGH | package-lock.json | 原版 1011 | Next.js 內的 PostCSS 8.4.31 有已公告的檔案讀取與其他風險；已覆寫至 8.5.35 | 9/10 |
| 3 | 🟠 HIGH | package-lock.json | 原版 1410 | source-map-js 1.2.1 處理惡意來源對照資料時可能使服務停止回應；已更新至 1.3.0 | 9/10 |
| 4 | 🟡 MEDIUM | package-lock.json | 原版 1257 | postcss-selector-parser 6.1.4 處理惡意選擇器時可能耗盡處理能力；已更新至 6.1.6 | 9/10 |

行號指修改前的版本；信心分數指套件版本受公告影響、且目前版本已更新的證據，不代表每個問題均已證實能在本專案實際被利用。

## 修補前後比較

| 套件 | 修補前 | 修補方法 | 修補後 | 驗證結果 |
|---|---|---|---|---|
| Next.js | 14.2.35，有自行託管時的已知風險 | 在 `package.json` 升級，並更新鎖定檔 | 15.5.29 | 通過：測試與建置成功，套件掃描未再回報 |
| Next.js 使用的 PostCSS | 8.4.31，有已知檔案讀取及跨站指令碼風險 | 使用 npm overrides 指定修補版本，並更新鎖定檔 | 8.5.35 | 通過：套件掃描未再回報，正式環境安裝確認載入修補版本 |
| source-map-js | 1.2.1，有處理惡意資料時卡住的風險 | 更新鎖定檔中的間接依賴 | 1.3.0 | 通過：套件掃描未再回報 |
| postcss-selector-parser | 6.1.4，有處理惡意選擇器時耗盡處理能力的風險 | 更新鎖定檔中的間接依賴 | 6.1.6 | 通過：套件掃描未再回報 |

「通過」表示當時的版本檢查及所列驗證成功，並非逐一重現攻擊或保證不存在其他漏洞；測試與建置是整體驗證，並非每項漏洞的專屬測試。

## 問題、條件與修復

1. **Next.js 伺服器端請求偽造（CVE-2026-44578）**：公告指出，使用內建 Node.js 伺服器自行託管，且伺服器可由不受信任的網路直接連接時，特殊 WebSocket 升級請求可能觸及內部服務或雲端中繼資料；Vercel 託管不受此公告影響。原始鎖定版本為 14.2.35，現為 15.5.29，超過公告的 15.5.16 修補版本。未對實際部署環境或外部服務進行攻擊測試。[官方公告](https://github.com/advisories/GHSA-c4j6-fc7j-m34r)
2. **PostCSS 的檔案讀取及跨站指令碼風險**：原本 Next.js 帶入的 8.4.31 受多項公告影響；例如，將攻擊者提供的 CSS 交由 PostCSS 處理、再回傳來源對照資料時可能洩露檔案內容，或將處理後的使用者 CSS 直接嵌入 HTML 時可能產生指令碼注入。未確認本專案存在這些輸入與輸出路徑。`package.json` 以 npm overrides 要求 Next.js 使用更新的 PostCSS，目前鎖定與安裝均為 8.5.35；此覆寫不同於 Next.js 15 原本指定的版本，已以現有測試與建置驗證，但不能保證涵蓋所有相容性情境。[檔案讀取公告](https://github.com/advisories/GHSA-6g55-p6wh-862q)、[後續修補公告](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp)、[路徑穿越公告](https://github.com/advisories/GHSA-r28c-9q8g-f849)、[跨站指令碼公告](https://github.com/advisories/GHSA-qx2v-qp2m-jg93)
3. **source-map-js 服務阻斷（CVE-2026-93749）**：受影響的程式若處理攻擊者控制的惡意來源對照資料，可能長時間卡住；未確認本專案提供此類輸入路徑。版本從 1.2.1 更新至 1.3.0。[官方公告](https://github.com/advisories/GHSA-68fv-2mgg-jv7q)
4. **postcss-selector-parser 處理耗時風險**：受影響的程式若處理惡意 CSS 選擇器，可能耗盡處理能力；未確認本專案提供此類輸入路徑。版本從 6.1.4 更新至 6.1.6。[官方公告](https://github.com/advisories/GHSA-rj75-hqrm-r3gf)

## 修改與驗證

- 修改 `package.json`、`package-lock.json`；`next-env.d.ts` 由 Next.js 15 建置自動更新。
- 在 Node.js 24 執行既有測試，22 項通過；正式版建置成功。
- 全部依賴及僅正式環境依賴的 `npm audit` 均回報 0 個已知漏洞；這僅反映當時公告資料，不代表沒有未知漏洞。
- 以僅安裝正式環境依賴的方式確認 Next.js 實際載入 PostCSS 8.5.35，之後恢復完整依賴。
- 下一代 Next.js 16 雖使用上游修補過的 PostCSS，但此專案升級時遇到 CSS 建置及既有 `lint` 指令不相容，因此選擇 Next.js 15 搭配覆寫以減少功能變更。Next.js 15 的原生 PostCSS 版本仍然較舊，日後升級框架時應重新評估並移除此覆寫。
- 安裝套件時執行環境原本是 Node.js 26，故出現版本警告；實際測試及建置使用專案要求的 Node.js 24。

## 覆蓋與限制

- 先前盤點了 39 個 Git 追蹤檔案，沒有未追蹤檔案；排除已安裝套件、建置產物與本機私密檔。
- 前端代理明確回報已檢查 `app/globals.css`、`app/layout.tsx`、`app/page.tsx`、`components/Navbar.tsx`、`components/TaiwanMap.tsx`、`components/TodayWeather.tsx`、`components/WeeklyForecast.tsx`，並追蹤 `lib/weather-display.ts`、`lib/cwa/types.ts`、`lib/cwa/normalize.ts`、`lib/cwa/client.ts`、`lib/db.ts`、`app/api/weather/route.ts`、`app/api/health/route.ts` 的相關資料流；未確認前端可利用漏洞。
- 其他代理沒有提供足以證明其指定範圍已逐檔檢查的清單，因此腳本、測試、文件、筆記本、圖片及其餘設定不能宣稱已完整檢查。圖片與筆記本輸出的內容也未經完整檢視。
- 未檢查部署平台、實際外部服務、版本歷史及本機私密檔；未執行侵入式驗證。這些限制代表仍可能存在本報告未發現的問題。
- 未建立 Issue。
