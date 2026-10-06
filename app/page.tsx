"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Navbar from "@/components/Navbar";
import TodayWeather from "@/components/TodayWeather";
import WeeklyForecast from "@/components/WeeklyForecast";
import { CountyWeather } from "@/lib/cwa/types";

const TaiwanMap = dynamic(() => import("@/components/TaiwanMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full aspect-[4/5] rounded-2xl bg-[#eff4ff] flex flex-col items-center justify-center text-primary text-sm gap-2">
      <span className="material-symbols-outlined text-[32px] animate-spin">
        sync
      </span>
      <span>正在為您載入 Google 地圖圖資...</span>
    </div>
  ),
});

const ALL_COUNTIES = [
  "基隆市", "臺北市", "新北市", "桃園市", "新竹市", "新竹縣", "苗栗縣",
  "臺中市", "彰化縣", "南投縣", "雲林縣", "嘉義市", "嘉義縣", "臺南市",
  "高雄市", "屏東縣", "宜蘭縣", "花蓮縣", "臺東縣", "澎湖縣", "金門縣", "連江縣",
];

export default function Home() {
  const [activeTab, setActiveTab] = useState<"today" | "weekly">("today");
  // 預設為臺中市（方便對照中央氣象署官方預報）
  const [selectedCounty, setSelectedCounty] = useState<string>("臺中市");
  const [weatherMap, setWeatherMap] = useState<Record<string, CountyWeather>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [unit, setUnit] = useState<"C" | "F">("C");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 載入即時天氣預報
  useEffect(() => {
    async function loadWeather() {
      try {
        setLoading(true);
        const res = await fetch("/api/weather");
        if (!res.ok) throw new Error(`HTTP error: ${res.status}`);
        const json = await res.json();
        if (!json.data || json.source !== "cwa-live") throw new Error("Invalid official weather response");
        if (json.data) {
          setErrorMessage(json.warnings?.length ? json.warnings.join(" ") : null);
          setWeatherMap(json.data);
        }
      } catch (err: any) {
        setWeatherMap({});
        setErrorMessage("暫時無法取得中央氣象署資料，請稍後重新整理。");
      } finally {
        setLoading(false);
      }
    }
    loadWeather();
    const timer = window.setInterval(loadWeather, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // 取得當前選定縣市的氣象資料（支援台/臺相容）
  const getSelectedCountyWeather = (): CountyWeather | null => {
    const direct = weatherMap[selectedCounty];
    if (direct) return direct;
    const normalized = selectedCounty.replace("台", "臺");
    if (weatherMap[normalized]) return weatherMap[normalized];
    const reverse = selectedCounty.replace("臺", "台");
    if (weatherMap[reverse]) return weatherMap[reverse];

    return null;
  };

  const currentWeather = getSelectedCountyWeather();

  const handleFocusMap = () => {
    const mapElem = document.getElementById("taiwanMain");
    if (mapElem) {
      mapElem.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        selectedCounty={selectedCounty}
        onCountySelect={(c) => setSelectedCounty(c)}
        counties={ALL_COUNTIES}
        unit={unit}
        setUnit={setUnit}
      />

      {/* Main Content Area */}
      <main className="w-full pt-32 flex-1 max-w-[1280px] mx-auto px-4 lg:px-8 pb-12">
        {errorMessage && (
          <div className="mb-6 p-3.5 rounded-xl bg-[#ffdad6] text-[#93000a] text-xs font-semibold flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">
              warning
            </span>
            <span>{errorMessage}</span>
          </div>
        )}

        {!currentWeather && <p role="status" className="p-6 text-center">{loading ? "正在讀取官方預報…" : "-"}</p>}

        {/* Tab 1: 今日天氣與互動地圖 */}
        {activeTab === "today" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 7 Columns: Hero & Weather Details */}
            <div className="lg:col-span-7">
              <TodayWeather
                weather={currentWeather}
                unit={unit}
                onFocusMap={handleFocusMap}
              />
            </div>

            {/* Right 5 Columns: Interactive SVG Map */}
            <div className="lg:col-span-5">
              <TaiwanMap
                weatherData={weatherMap}
                selectedCounty={selectedCounty}
                onCountySelect={(c) => setSelectedCounty(c)}
                unit={unit}
              />
            </div>
          </div>
        )}

        {/* Tab 2: 一週生活預報與走勢圖 */}
        {activeTab === "weekly" && (
          <WeeklyForecast weather={currentWeather} unit={unit} />
        )}
      </main>

      {/* Footer */}
      <footer className="w-full bg-[#eff4ff] mt-auto border-t border-outline-variant/30">
        <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-center md:justify-start gap-1.5 text-primary">
                <span className="material-symbols-outlined text-[20px]">
                  verified
                </span>
                <span className="font-heading font-semibold text-sm text-[#0b1c30]">
                  台灣天氣通 Taiwan Weather GIS
                </span>
              </div>
              <p className="text-xs text-[#707881]">
                資料來源：交通部中央氣象署 (CWA) 開放資料平臺。每 10 分鐘同步預報；缺值顯示「-」。
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#3f4850]">
              <a
                href="https://opendata.cwa.gov.tw/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-primary transition-colors"
              >
                中央氣象署開放平臺
              </a>
              <span>•</span>
              <button
                type="button"
                onClick={() => setActiveTab("today")}
                className="hover:text-primary transition-colors"
              >
                回到首頁預報
              </button>
            </div>
          </div>
          <div className="mt-6 pt-4 border-t border-outline-variant/20 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#707881]">
            <p>© 2026 台灣天氣通 Taiwan Weather. 極簡、明確、好管理。</p>
            <p>顯示預報資料；氣溫非即時觀測值</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
