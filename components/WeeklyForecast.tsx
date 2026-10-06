"use client";

import React from "react";
import { formatRain, formatTemperature, formatText, weatherIcon } from "@/lib/weather-display";
import { CountyWeather } from "@/lib/cwa/types";

interface WeeklyForecastProps {
  weather: CountyWeather | null;
  unit: "C" | "F";
}

export default function WeeklyForecast({ weather, unit }: WeeklyForecastProps) {
  if (!weather || weather.weekly.length === 0) {
    return (
      <div className="p-8 text-center text-[#707881] bg-white rounded-2xl border border-outline-variant/30">
        -
      </div>
    );
  }

  const { weekly, county } = weather;

  const formatTemp = (value: number | null) => formatTemperature(value, unit);

  // SVG 曲線圖坐標生成 (7 個點，寬度 700，高度 160)
  // X 坐標: 50, 150, 250, 350, 450, 550, 650
  const xCoords = [50, 150, 250, 350, 450, 550, 650];
  const maxTemps = weekly.flatMap((d) => d.maxTemp === null ? [] : [d.maxTemp]);
  const minTemps = weekly.flatMap((d) => d.minTemp === null ? [] : [d.minTemp]);

  const temperatures = [...maxTemps, ...minTemps];
  const highestOverall = temperatures.length ? Math.max(...temperatures) : null;
  const lowestOverall = temperatures.length ? Math.min(...temperatures) : null;

  // 映射溫度到 Y 坐標 (高溫在 20~80, 低溫在 90~140)
  const getY = (t: number, minBound: number, maxBound: number) => {
    if (highestOverall === null || lowestOverall === null) return (minBound + maxBound) / 2;
    const ratio = highestOverall === lowestOverall ? 0.5 : (highestOverall - t) / (highestOverall - lowestOverall);
    return minBound + ratio * (maxBound - minBound);
  };

  const highPoints = weekly.map((d, i) => ({
    x: xCoords[i],
    y: d.maxTemp === null ? null : Math.round(getY(d.maxTemp, 25, 140)),
    temp: d.maxTemp,
  }));

  const lowPoints = weekly.map((d, i) => ({
    x: xCoords[i],
    y: d.minTemp === null ? null : Math.round(getY(d.minTemp, 25, 140)),
    temp: d.minTemp,
  }));

  // 生成平滑路徑
  const createSmoothPath = (pts: { x: number; y: number | null }[]) => {
    let path = "";
    let connected = false;
    for (const point of pts) {
      if (point.y === null) { connected = false; continue; }
      path += ` ${connected ? "L" : "M"} ${point.x},${point.y}`;
      connected = true;
    }
    return path;
  };

  const highPath = createSmoothPath(highPoints);
  const lowPath = createSmoothPath(lowPoints);

  return (
    <div className="flex flex-col gap-8">
      {/* Friendly Island Notification Banner */}
      <section className="bg-white rounded-2xl shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border border-outline-variant/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-tertiary-fixed flex items-center justify-center text-tertiary shrink-0">
            <span className="material-symbols-outlined text-[22px]">eco</span>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-tertiary/10 text-tertiary">
                縣市預報
              </span>
              <span className="text-sm font-semibold text-[#0b1c30]">
                中央氣象署一週預報
              </span>
            </div>
            <p className="text-xs text-[#707881] mt-0.5">
              {county} 白天最高、夜間最低溫；「-」代表官方未提供資料。
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-end sm:self-auto text-xs text-[#707881]">
          <span>CWA 官方預報</span>
        </div>
      </section>

      {/* 7-Day Visual Forecast Timeline */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[22px]">
              calendar_month
            </span>
            <h3 className="font-heading font-bold text-lg text-[#0b1c30]">
              {county} 未來 7 天生活走勢
            </h3>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-xs text-[#707881]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#fea619] inline-block"></span>
              溫暖好天
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block"></span>
              陣雨留意
            </span>
          </div>
        </div>

        {/* 7 Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {weekly.map((day, idx) => {
            const isWeekend = day.dayOfWeek.includes("六") || day.dayOfWeek.includes("日");
            return (
              <div
                key={idx}
                className={`bg-white rounded-2xl p-4 shadow-sm border flex flex-col justify-between hover:shadow-md transition-shadow relative overflow-hidden group ${
                  isWeekend
                    ? "border-secondary/40 ring-1 ring-secondary-fixed/50"
                    : "border-outline-variant/30"
                }`}
              >
                {day.tag && (
                  <div className="absolute top-0 right-0 px-2 py-0.5 rounded-bl-lg bg-secondary-container text-white text-[10px] font-bold">
                    {day.tag}
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span
                      className={`text-sm font-bold ${
                        idx === 0 ? "text-primary" : isWeekend ? "text-secondary" : "text-[#0b1c30]"
                      }`}
                    >
                      {day.dayOfWeek}
                    </span>
                    <span className="text-[11px] text-[#707881]">{day.date}</span>
                  </div>
                </div>

                <div className="my-4 flex flex-col items-center">
                  <div className="w-12 h-12 rounded-xl bg-[#eff4ff] flex items-center justify-center text-primary mb-1.5 group-hover:scale-110 transition-transform">
                    <span className="material-symbols-outlined text-[28px]">
                      {weatherIcon(day.weather)}
                    </span>
                  </div>
                  <span className="text-sm font-semibold text-[#0b1c30]">
                    {formatText(day.weather)}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5 mt-auto">
                  <div className="flex items-baseline justify-between text-xs font-semibold">
                    <span className="text-secondary font-bold text-base">
                      {formatTemp(day.maxTemp)}
                    </span>
                    <span className="text-[#707881]">
                      {formatTemp(day.minTemp)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-1 py-1 rounded-lg bg-[#eff4ff] text-primary text-[11px] font-medium">
                    <span className="material-symbols-outlined text-[13px]">
                      water_drop
                    </span>
                    <span>日 {formatRain(day.dayRainProb)}／夜 {formatRain(day.nightRainProb)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 7-Day SVG Temperature Waveform Chart */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-outline-variant/30">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[22px]">
              show_chart
            </span>
            <h3 className="font-heading font-bold text-lg text-[#0b1c30]">
              7 天日夜氣溫走勢圖 (°{unit})
            </h3>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-secondary">
              <span className="w-3 h-1 bg-[#fea619] rounded-full"></span> 白天最高氣溫
            </span>
            <span className="flex items-center gap-1.5 text-primary">
              <span className="w-3 h-1 bg-primary rounded-full"></span> 夜間最低氣溫
            </span>
          </div>
        </div>

        {/* SVG Chart */}
        {temperatures.length === 0 ? <p className="text-center">-</p> : <div className="w-full overflow-x-auto">
          <div className="min-w-[680px] h-48 py-2">
            <svg
              className="w-full h-full overflow-visible"
              viewBox="0 0 700 160"
            >
              {/* Grid lines */}
              <line
                stroke="#707881"
                strokeDasharray="4"
                strokeOpacity="0.15"
                x1="20"
                x2="680"
                y1="35"
                y2="35"
              />
              <line
                stroke="#707881"
                strokeDasharray="4"
                strokeOpacity="0.15"
                x1="20"
                x2="680"
                y1="75"
                y2="75"
              />
              <line
                stroke="#707881"
                strokeDasharray="4"
                strokeOpacity="0.15"
                x1="20"
                x2="680"
                y1="115"
                y2="115"
              />

              {/* High Temp Curve */}
              <path
                d={highPath}
                fill="none"
                stroke="#fea619"
                strokeWidth="3.5"
                strokeLinecap="round"
              />

              {/* Low Temp Curve */}
              <path
                d={lowPath}
                fill="none"
                stroke="#006194"
                strokeWidth="3"
                strokeDasharray="4 2"
                strokeLinecap="round"
              />

              {/* High Temp Dots and Labels */}
              {highPoints.map((pt, i) => pt.y === null ? null : (
                <g key={`h-${i}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    fill="#ffffff"
                    stroke="#fea619"
                    strokeWidth="3"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 10}
                    textAnchor="middle"
                    className="text-xs font-bold fill-[#855300] font-heading"
                  >
                    {formatTemp(pt.temp)}
                  </text>
                </g>
              ))}

              {/* Low Temp Dots and Labels */}
              {lowPoints.map((pt, i) => pt.y === null ? null : (
                <g key={`l-${i}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="3.5"
                    fill="#ffffff"
                    stroke="#006194"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y + 16}
                    textAnchor="middle"
                    className="text-xs font-medium fill-[#006194]"
                  >
                    {formatTemp(pt.temp)}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        }

        <div className="mt-2 flex items-center justify-between text-xs text-[#707881] px-4">
          {weekly.map((d, i) => (
            <span key={i} className={i === 0 ? "font-bold text-primary" : ""}>
              {d.dayOfWeek} ({d.date})
            </span>
          ))}
        </div>
      </section>

    </div>
  );
}
