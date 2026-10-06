export interface WeatherElementTime {
  startTime: string;
  endTime: string;
  parameter: {
    parameterName: string;
    parameterValue?: string;
    parameterUnit?: string;
  };
}

export interface WeatherElement {
  elementName: "Wx" | "MaxT" | "MinT" | "CI" | "PoP" | string;
  time: WeatherElementTime[];
}

export interface CWALocation {
  locationName: string;
  weatherElement: WeatherElement[];
}

export interface CWAWeekTimeItem {
  StartTime: string;
  EndTime: string;
  ElementValue: Record<string, string>[];
}

export interface CWAWeekWeatherElement {
  ElementName: string;
  Description?: string;
  Time: CWAWeekTimeItem[];
}

export interface CWAWeekLocation {
  LocationName: string;
  Geocode?: string;
  Latitude?: string;
  Longitude?: string;
  WeatherElement: CWAWeekWeatherElement[];
}

export interface NormalizedForecastPeriod {
  startTime: string;
  endTime: string;
  weather: string;
  weatherCode: string;
  maxTemp: number | null;
  minTemp: number | null;
  comfort: string;
  rainProb: number | null;
  periodName?: string;
  timeRangeDisplay?: string;
}

export interface CountyWeather {
  county: string;
  updatedAt: string;
  current: {
    temp: number | null;
    apparentTemp: number | null;
    minApparentTemp: number | null;
    maxApparentTemp: number | null;
    weather: string;
    weatherCode: string;
    comfort: string;
    rainProb: number | null;
    uvIndex: number | null;
    aqi: number | null;
    advice: string;
    sunrise: string | null;
    sunset: string | null;
  };
  periods: NormalizedForecastPeriod[];
  weekly: {
    date: string;
    dayOfWeek: string;
    weather: string;
    weatherCode: string;
    maxTemp: number | null;
    minTemp: number | null;
    rainProb: number | null;
    dayRainProb: number | null;
    nightRainProb: number | null;
    tag?: string;
  }[];
}

export interface SunTimes {
  sunrise: string | null;
  sunset: string | null;
}
