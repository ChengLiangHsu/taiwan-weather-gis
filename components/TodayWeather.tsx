"use client";

import React from "react";
import { formatNumber, formatRain, formatTemperature, formatText, uvLevel, weatherIcon } from "@/lib/weather-display";
import { CountyWeather } from "@/lib/cwa/types";

interface TodayWeatherProps {
  weather: CountyWeather | null;
  unit: "C" | "F";
  onFocusMap: () => void;
}

export default function TodayWeather({
  weather,
  unit,
  onFocusMap,
}: TodayWeatherProps) {


  if (!weather) {
    return (
      <div className="p-8 text-center text-[#707881] bg-white rounded-2xl border border-outline-variant/30">
        -
      </div>
    );
  }

  const { current, periods, weekly, county } = weather;
  const todayHigh = weekly[0]?.maxTemp ?? null;
  const todayLow = weekly[0]?.minTemp ?? null;

  // 轉換溫度
  const formatTemp = (value: number | null) => formatTemperature(value, unit);

  return (
    <div className="flex flex-col gap-6">
      {/* Broadcast Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center justify-center w-2.5 h-2.5 rounded-full bg-tertiary animate-ping"></span>
          <span className="text-tertiary font-semibold tracking-wider uppercase">
            縣市天氣預報
          </span>
          <span className="text-outline-variant">•</span>
          <span className="text-[#3f4850] font-medium">
            中央氣象署 CWA 預報資料
          </span>
        </div>
        <div className="flex items-center gap-1.5 self-start sm:self-auto bg-[#eff4ff] px-3 py-1 rounded-full text-xs text-[#3f4850] shadow-sm">
          <span className="material-symbols-outlined text-[15px] text-secondary">
            wb_twilight
          </span>
          <span>日出 {formatText(current.sunrise)} • 日落 {formatText(current.sunset)}</span>
        </div>
      </div>

      {/* Hero Condition Card */}
      <section className="relative overflow-hidden bg-white rounded-2xl shadow-sm border border-outline-variant/30 p-6 sm:p-8">
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-primary-fixed/30 blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 right-1/4 w-40 h-40 rounded-full bg-secondary-fixed/20 blur-2xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col gap-4">
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[24px]">
                  location_on
                </span>
                <h1 className="font-heading font-bold text-2xl sm:text-3xl text-[#0b1c30] tracking-tight">
                  {county}
                </h1>
                <button
                  type="button"
                  onClick={onFocusMap}
                  className="ml-2 px-2.5 py-1 rounded-full bg-[#e5eeff] hover:bg-[#dce9ff] transition-colors text-xs font-semibold text-primary flex items-center gap-0.5"
                >
                  切換縣市
                  <span className="material-symbols-outlined text-[14px]">
                    unfold_more
                  </span>
                </button>
              </div>
              <p className="text-xs text-[#707881] mt-1">
                本時段預報平均溫度（非即時觀測）
              </p>
            </div>
            {periods[0] && (
              <div className="hidden sm:flex flex-col items-end">
                <span className="px-3 py-1 rounded-full bg-primary-fixed text-[#004b73] text-xs font-semibold">
                  白天最高 {formatTemp(todayHigh)} / 夜間最低 {formatTemp(todayLow)}
                </span>
              </div>
            )}
          </div>

          <div className="my-2 flex items-center justify-between gap-4">
            <div className="flex items-baseline gap-4">
              <span className="font-heading font-bold text-5xl sm:text-6xl text-[#0b1c30] leading-none tracking-tight">
                {formatTemp(current.temp)}
              </span>
              <div className="flex flex-col">
                <span className="font-heading font-semibold text-lg text-[#0b1c30]">
                  {formatText(current.weather)}
                </span>
                <span className="text-xs sm:text-sm text-[#3f4850] flex items-center gap-1">
                  預報體感範圍{" "}
                  <span className="text-primary font-bold text-sm sm:text-base">
                    {formatTemp(current.minApparentTemp)} ~ {formatTemp(current.maxApparentTemp)}
                  </span>
                </span>
              </div>
            </div>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#eff4ff] flex items-center justify-center text-primary-container shadow-inner">
              <span className="material-symbols-outlined text-[42px] sm:text-[52px]">
                {weatherIcon(current.weather)}
              </span>
            </div>
          </div>

          {/* Living Advice Bar */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-[#eff4ff]/70 flex items-start gap-3 border border-outline-variant/20">
            <div className="w-8 h-8 rounded-lg bg-secondary-fixed flex items-center justify-center text-secondary shrink-0 mt-0.5">
              <span className="material-symbols-outlined text-[20px]">
                umbrella
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-bold text-[#0b1c30]">
                官方生活建議
              </span>
              <p className="text-xs sm:text-sm text-[#3f4850] leading-relaxed mt-0.5">
                {formatText(current.advice)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Metric Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Rain Prob */}
        <div className="bg-white p-4 rounded-xl border border-outline-variant/30 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between text-primary">
            <span className="text-xs text-[#3f4850] font-medium">降雨機率</span>
            <span className="material-symbols-outlined text-[20px]">
              water_drop
            </span>
          </div>
          <div className="my-2">
            <span className="font-heading font-bold text-2xl text-primary">
              {formatRain(current.rainProb)}
            </span>
          </div>
          <span className="text-[11px] text-[#707881] flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-primary-fixed inline-block"></span>
            本時段降雨機率
          </span>
        </div>

        {/* Comfort */}
        <div className="bg-white p-4 rounded-xl border border-outline-variant/30 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between text-secondary">
            <span className="text-xs text-[#3f4850] font-medium">舒適度感受</span>
            <span className="material-symbols-outlined text-[20px]">
              thermostat
            </span>
          </div>
          <div className="my-2">
            <span className="font-heading font-bold text-lg sm:text-xl text-secondary">
              {formatText(current.comfort)}
            </span>
          </div>
          <span className="text-[11px] text-[#707881] truncate">
            官方預報舒適度範圍
          </span>
        </div>

        {/* AQI */}
        <div className="bg-white p-4 rounded-xl border border-outline-variant/30 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between text-tertiary">
            <span className="text-xs text-[#3f4850] font-medium">空氣品質 AQI</span>
            <span className="material-symbols-outlined text-[20px]">air</span>
          </div>
          <div className="my-2 flex items-baseline gap-1.5">
            <span className="font-heading font-bold text-2xl text-tertiary">
              {formatNumber(current.aqi)}
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-tertiary-fixed text-tertiary text-[10px] font-bold">
              -
            </span>
          </div>
          <span className="text-[11px] text-[#707881]">本平台尚未串接空品資料</span>
        </div>

        {/* UV Index */}
        <div className="bg-white p-4 rounded-xl border border-outline-variant/30 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between text-secondary">
            <span className="text-xs text-[#3f4850] font-medium">紫外線指數</span>
            <span className="material-symbols-outlined text-[20px]">
              wb_sunny
            </span>
          </div>
          <div className="my-2 flex items-baseline gap-1.5">
            <span className="font-heading font-bold text-2xl text-secondary">
              {formatNumber(current.uvIndex)}
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-secondary-fixed text-secondary text-[10px] font-bold">
              {uvLevel(current.uvIndex)}
            </span>
          </div>
          <span className="text-[11px] text-[#707881]">正午出門注意防曬</span>
        </div>
      </section>

      {/* 36-Hour Period Forecast (對齊氣象署官網三大時段卡片) */}
      <section className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-outline-variant/30">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">
              calendar_view_day
            </span>
            <h2 className="font-heading font-semibold text-base sm:text-lg text-[#0b1c30]">
              中央氣象署 今明 36 小時預報
            </h2>
          </div>
          <span className="text-xs text-[#707881]">官方分段預報</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {periods.length === 0 && <p>-</p>}
          {periods.slice(0, 3).map((p, idx) => (
            <div
              key={idx}
              className={`flex flex-col items-center justify-between p-4 rounded-xl text-center shadow-sm border transition-all ${
                idx === 0
                  ? "bg-[#eff4ff] border-primary/30"
                  : "bg-white border-outline-variant/20 hover:bg-[#eff4ff]/40"
              }`}
            >
              <div className="w-full flex items-center justify-between border-b border-outline-variant/20 pb-2 mb-2">
                <span className="font-semibold text-sm text-primary">
                  {formatText(p.periodName)}
                </span>
                <span className="text-xs text-[#707881]">
                  {formatText(p.timeRangeDisplay)}
                </span>
              </div>

              <span className="material-symbols-outlined text-[36px] text-primary my-2">
                {weatherIcon(p.weather)}
              </span>

              <span className="text-sm font-medium text-[#3f4850] mb-1">
                {formatText(p.weather)}
              </span>

              <span className="font-heading font-bold text-xl text-[#0b1c30]">
                {formatTemp(p.minTemp)} ~ {formatTemp(p.maxTemp)}
              </span>

              <div className="mt-3 w-full flex items-center justify-between text-xs text-[#707881] pt-2 border-t border-outline-variant/20">
                <div className="flex items-center gap-1 text-primary">
                  <span className="material-symbols-outlined text-[14px]">
                    water_drop
                  </span>
                  <span>{formatRain(p.rainProb)}</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-surface-container-low text-[#3f4850] font-medium">
                  {formatText(p.comfort)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

    </div>
  );
}
