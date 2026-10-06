import { CWALocation, CWAWeekLocation, CountyWeather, NormalizedForecastPeriod, SunTimes } from "./types";

export function numberOrNull(value: string | null | undefined): number | null {
  if (!value?.trim() || value === "-") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const textOrMissing = (value: string | undefined) => {
  const text = value?.trim();
  return !text || text === "－" ? "-" : text;
};

// 36 小時 API 的時間沒有時區，明確指定臺灣時間，避免 Vercel UTC 誤讀。
const taipeiISO = (value: string) => /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value.replace(" ", "T")}+08:00`;
const dateKey = (value: string | Date) => new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
const hour = (value: string) => new Date(value).toLocaleTimeString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });
const isNight = (value: string) => hour(value) >= "18:00" || hour(value) < "06:00";

function labelPeriod(start: string, end: string, now: Date) {
  const day = dateKey(start);
  const today = dateKey(now);
  const tomorrow = dateKey(new Date(now.getTime() + 86400000));
  const label = day === today ? "今日" : day === tomorrow ? "明日" : day.slice(5).replace("-", "/");
  return { periodName: `${label}${isNight(start) ? "夜間" : "白天"}`, timeRangeDisplay: `${hour(start)} - ${hour(end)}` };
}

function summary(county: string, periods: NormalizedForecastPeriod[], now: Date): CountyWeather {
  const first = periods[0];
  return {
    county,
    updatedAt: now.toISOString(),
    current: {
      temp: null, apparentTemp: null, minApparentTemp: null, maxApparentTemp: null,
      weather: first?.weather ?? "-", weatherCode: first?.weatherCode ?? "",
      comfort: first?.comfort ?? "-", rainProb: first?.rainProb ?? null,
      uvIndex: null, aqi: null, sunrise: null, sunset: null,
      advice: "-", // 目前資料集未串接官方生活建議，不自行產生。
    },
    periods, weekly: [],
  };
}

export function normalizeCWALocation(loc: CWALocation, now = new Date()): CountyWeather {
  const get = (name: string) => loc.weatherElement.find(e => e.elementName === name)?.time ?? [];
  const value = (name: string, start: string) => get(name).find(t => t.startTime === start)?.parameter;
  const periods = get("Wx").filter(t => new Date(taipeiISO(t.endTime)) > now).slice(0, 3).map(t => ({
    startTime: taipeiISO(t.startTime), endTime: taipeiISO(t.endTime),
    weather: textOrMissing(t.parameter.parameterName), weatherCode: t.parameter.parameterValue || "",
    maxTemp: numberOrNull(value("MaxT", t.startTime)?.parameterName),
    minTemp: numberOrNull(value("MinT", t.startTime)?.parameterName),
    comfort: textOrMissing(value("CI", t.startTime)?.parameterName),
    rainProb: numberOrNull(value("PoP", t.startTime)?.parameterName),
    ...labelPeriod(taipeiISO(t.startTime), taipeiISO(t.endTime), now),
  }));
  // 36 小時資料無法提供真實一週預報，保持空陣列。
  return summary(loc.locationName, periods, now);
}

export function normalizeCWAWeekLocation(loc: CWAWeekLocation, sun?: SunTimes, now = new Date()): CountyWeather {
  const get = (name: string) => loc.WeatherElement.find(e => e.ElementName === name)?.Time ?? [];
  // 依時間範圍對齊；缺一個時段時不能錯用下一筆數值。
  const value = (name: string, start: string) => get(name).find(t => new Date(t.StartTime) <= new Date(start) && new Date(start) < new Date(t.EndTime))?.ElementValue[0];
  const num = (name: string, field: string, start: string) => numberOrNull(value(name, start)?.[field]);
  const comfort = (start: string) => {
    const low = textOrMissing(value("最小舒適度指數", start)?.MinComfortIndexDescription);
    const high = textOrMissing(value("最大舒適度指數", start)?.MaxComfortIndexDescription);
    if (low === "-" || high === "-") return "-";
    return low === high ? low : `${low}至${high}`;
  };
  const times = get("最高溫度").filter(t => new Date(t.EndTime) > now).sort((a,b) => Date.parse(a.StartTime) - Date.parse(b.StartTime));
  const periods = times.slice(0,3).map(t => ({
    startTime: t.StartTime, endTime: t.EndTime,
    maxTemp: numberOrNull(t.ElementValue[0]?.MaxTemperature),
    minTemp: num("最低溫度", "MinTemperature", t.StartTime),
    weather: textOrMissing(value("天氣現象", t.StartTime)?.Weather),
    weatherCode: value("天氣現象", t.StartTime)?.WeatherCode || "",
    rainProb: num("12小時降雨機率", "ProbabilityOfPrecipitation", t.StartTime),
    comfort: comfort(t.StartTime), ...labelPeriod(t.StartTime, t.EndTime, now),
  }));
  const result = summary(loc.LocationName, periods, now);
  const start = periods[0]?.startTime;
  if (start) {
    result.current.temp = num("平均溫度", "Temperature", start);
    result.current.minApparentTemp = num("最低體感溫度", "MinApparentTemperature", start);
    result.current.maxApparentTemp = num("最高體感溫度", "MaxApparentTemperature", start);
    result.current.uvIndex = num("紫外線指數", "UVIndex", start);
  }
  result.current.sunrise = sun?.sunrise ?? null;
  result.current.sunset = sun?.sunset ?? null;

  const days = [...new Set(times.map(t => dateKey(t.StartTime)))].slice(0,7);
  result.weekly = days.map(day => {
    const dayTime = times.find(t => dateKey(t.StartTime) === day && !isNight(t.StartTime));
    const nightTime = times.find(t => dateKey(t.StartTime) === day && isNight(t.StartTime));
    const weatherTime = dayTime ?? nightTime;
    const dayRainProb = dayTime ? num("12小時降雨機率", "ProbabilityOfPrecipitation", dayTime.StartTime) : null;
    const nightRainProb = nightTime ? num("12小時降雨機率", "ProbabilityOfPrecipitation", nightTime.StartTime) : null;
    const weekday = new Date(`${day}T12:00:00+08:00`).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei", weekday: "short" });
    const [,month,date] = day.split("-");
    return {
      date: `${Number(month)}/${Number(date)}`, dayOfWeek: day === dateKey(now) ? "今天" : weekday,
      maxTemp: dayTime ? numberOrNull(dayTime.ElementValue[0]?.MaxTemperature) : null,
      minTemp: nightTime ? num("最低溫度", "MinTemperature", nightTime.StartTime) : null,
      weather: weatherTime ? textOrMissing(value("天氣現象", weatherTime.StartTime)?.Weather) : "-",
      weatherCode: weatherTime ? value("天氣現象", weatherTime.StartTime)?.WeatherCode || "" : "",
      dayRainProb, nightRainProb,
      rainProb: dayRainProb === null || nightRainProb === null ? null : Math.max(dayRainProb, nightRainProb),
    };
  });
  return result;
}
