import type { AppLanguage } from "@openpaper/shared";
import { cachedPluginData, fetchJsonWithTimeout } from "../utils/httpCache.js";

export interface ResolvedLocation {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export interface WeatherHourlyPoint {
  timeIso: string;
  hourLabel: string;
  temp: number;
  precipProb: number;
  code: number;
}

export interface WeatherDailyPoint {
  dateIso: string;
  weekdayShort: string;
  dateShort: string;
  code: number;
  tempMin: number;
  tempMax: number;
  precipProbMax: number;
  sunrise: string;
  sunset: string;
}

export interface WeatherBundle {
  locationName: string;
  locationSub: string;
  current: {
    temp: number;
    apparentTemp: number;
    code: number;
    windSpeed: number;
    humidity: number;
    isDay: boolean;
  };
  hourly: WeatherHourlyPoint[];
  daily: WeatherDailyPoint[];
  fetchedAt: string;
}

export function describeWmoCode(
  code: number,
  lang: AppLanguage = "de"
): {
  label: string;
  kind: "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "storm";
} {
  const isEn = lang === "en";
  if (code === 0) return { label: isEn ? "Clear & Sunny" : "Klar & Sonnig", kind: "clear" };
  if (code === 1) return { label: isEn ? "Mostly Clear" : "Überwiegend klar", kind: "partly" };
  if (code === 2) return { label: isEn ? "Partly Cloudy" : "Leicht bewölkt", kind: "partly" };
  if (code === 3) return { label: isEn ? "Overcast" : "Bedeckt", kind: "cloudy" };
  if (code === 45 || code === 48) return { label: isEn ? "Fog" : "Nebel", kind: "fog" };
  if (code >= 51 && code <= 57) return { label: isEn ? "Drizzle" : "Nieselregen", kind: "drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82))
    return { label: isEn ? "Rain" : "Regen", kind: "rain" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return { label: isEn ? "Snowfall" : "Schneefall", kind: "snow" };
  if (code >= 95) return { label: isEn ? "Thunderstorm" : "Gewitter", kind: "storm" };
  return { label: isEn ? "Variable" : "Wechselhaft", kind: "cloudy" };
}

export function renderSpectraWeatherIcon(code: number, sizePx: number, isDay = true): string {
  const { kind } = describeWmoCode(code);

  const cloudPath =
    '<path d="M26 56h46a14 14 0 0 0 2-27.8A20 20 0 0 0 36 22a16 16 0 0 0-10 34Z" fill="#FFFFFF" stroke="#000000" stroke-width="5" stroke-linejoin="round"/>';

  if (kind === "clear") {
    if (!isDay) {
      return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <path d="M62 20a28 28 0 1 0 22 46 22 22 0 0 1-22-46Z" fill="#FFFF00" stroke="#000000" stroke-width="5" stroke-linejoin="round"/>
      </svg>`;
    }
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="22" fill="#FFFF00" stroke="#000000" stroke-width="5"/>
      <g stroke="#000000" stroke-width="5" stroke-linecap="round">
        <line x1="50" y1="10" x2="50" y2="20"/><line x1="50" y1="80" x2="50" y2="90"/>
        <line x1="10" y1="50" x2="20" y2="50"/><line x1="80" y1="50" x2="90" y2="50"/>
        <line x1="21" y1="21" x2="28" y2="28"/><line x1="72" y1="72" x2="79" y2="79"/>
        <line x1="79" y1="21" x2="72" y2="28"/><line x1="28" y1="72" x2="21" y2="79"/>
      </g>
    </svg>`;
  }

  if (kind === "partly") {
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <circle cx="34" cy="34" r="16" fill="#FFFF00" stroke="#000000" stroke-width="4.5"/>
      <g stroke="#000000" stroke-width="4" stroke-linecap="round">
        <line x1="34" y1="9" x2="34" y2="14"/><line x1="9" y1="34" x2="14" y2="34"/>
        <line x1="16" y1="16" x2="20" y2="20"/><line x1="52" y1="16" x2="48" y2="20"/>
      </g>
      <g transform="translate(8,18)">${cloudPath}</g>
    </svg>`;
  }

  if (kind === "cloudy") {
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(0,16)">${cloudPath}</g>
    </svg>`;
  }

  if (kind === "fog") {
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(0,4)">${cloudPath}</g>
      <g stroke="#000000" stroke-width="5" stroke-linecap="round">
        <line x1="20" y1="72" x2="80" y2="72"/>
        <line x1="28" y1="84" x2="72" y2="84"/>
      </g>
    </svg>`;
  }

  if (kind === "drizzle" || kind === "rain") {
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(0,4)">${cloudPath}</g>
      <g stroke="#0000FF" stroke-width="6" stroke-linecap="round">
        <line x1="34" y1="68" x2="29" y2="84"/>
        <line x1="52" y1="68" x2="47" y2="88"/>
        <line x1="70" y1="68" x2="65" y2="84"/>
      </g>
    </svg>`;
  }

  if (kind === "snow") {
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(0,4)">${cloudPath}</g>
      <g fill="#0000FF">
        <circle cx="34" cy="76" r="5"/>
        <circle cx="52" cy="84" r="5"/>
        <circle cx="68" cy="76" r="5"/>
      </g>
    </svg>`;
  }

  // Storm
  return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <g transform="translate(0,2)">${cloudPath}</g>
    <polygon points="52,58 38,77 50,77 44,94 66,70 53,70" fill="#FF0000" stroke="#000000" stroke-width="2.5" stroke-linejoin="round"/>
  </svg>`;
}

export async function resolveLocation(
  locationName: string,
  latOverride: number | undefined,
  lonOverride: number | undefined,
  cacheRoot: string,
  lang: AppLanguage = "de"
): Promise<ResolvedLocation> {
  if (
    typeof latOverride === "number" &&
    typeof lonOverride === "number" &&
    Number.isFinite(latOverride) &&
    Number.isFinite(lonOverride) &&
    (latOverride !== 0 || lonOverride !== 0)
  ) {
    return {
      name: locationName.trim() || `${latOverride.toFixed(2)}, ${lonOverride.toFixed(2)}`,
      latitude: latOverride,
      longitude: lonOverride,
    };
  }

  const query = locationName.trim() || "Berlin";
  const { data } = await cachedPluginData<ResolvedLocation>(
    cacheRoot,
    `geo-${lang}-${query.toLowerCase()}`,
    7 * 24 * 60 * 60 * 1000,
    async () => {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        query
      )}&count=1&language=${lang}&format=json`;
      const res = await fetchJsonWithTimeout<{
        results?: Array<{
          name: string;
          admin1?: string;
          country?: string;
          latitude: number;
          longitude: number;
        }>;
      }>(url);
      const first = res.results?.[0];
      if (!first) {
        throw new Error(
          lang === "en" ? `Location "${query}" not found.` : `Ort "${query}" nicht gefunden.`
        );
      }
      return {
        name: first.name,
        admin1: first.admin1,
        country: first.country,
        latitude: first.latitude,
        longitude: first.longitude,
      };
    }
  );
  return data;
}

interface OpenMeteoForecastResponse {
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    weather_code: number;
    wind_speed_10m: number;
    relative_humidity_2m: number;
    is_day?: number;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability: number[];
    weather_code: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    sunrise: string[];
    sunset: string[];
    precipitation_probability_max: number[];
  };
}

export async function fetchWeatherBundle(params: {
  location: string;
  latitude?: number;
  longitude?: number;
  forecastDays?: number;
  timezone: string;
  cacheRoot: string;
  lang?: AppLanguage;
}): Promise<WeatherBundle> {
  const lang = params.lang ?? "de";
  const locale = lang === "en" ? "en-US" : "de-DE";
  const loc = await resolveLocation(
    params.location,
    params.latitude,
    params.longitude,
    params.cacheRoot,
    lang
  );
  const days = Math.max(3, Math.min(7, params.forecastDays ?? 5));

  const { data } = await cachedPluginData<WeatherBundle>(
    params.cacheRoot,
    `wx-${lang}-${loc.latitude.toFixed(3)}-${loc.longitude.toFixed(3)}-${days}`,
    20 * 60 * 1000,
    async () => {
      const url =
        `https://api.open-meteo.com/v1/forecast` +
        `?latitude=${loc.latitude.toFixed(4)}` +
        `&longitude=${loc.longitude.toFixed(4)}` +
        `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,is_day` +
        `&hourly=temperature_2m,precipitation_probability,weather_code` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max` +
        `&timezone=${encodeURIComponent(params.timezone)}` +
        `&forecast_days=${days}`;

      const raw = await fetchJsonWithTimeout<OpenMeteoForecastResponse>(url);

      // Slice 18 upcoming hourly points starting near current hour
      const nowPrefix = raw.current.time.slice(0, 13);
      let startIdx = raw.hourly.time.findIndex((t) => t.startsWith(nowPrefix));
      if (startIdx < 0) startIdx = 0;

      const hourly: WeatherHourlyPoint[] = [];
      for (let i = startIdx; i < Math.min(raw.hourly.time.length, startIdx + 18); i++) {
        const timeIso = raw.hourly.time[i]!;
        hourly.push({
          timeIso,
          hourLabel: timeIso.slice(11, 16),
          temp: raw.hourly.temperature_2m[i] ?? 0,
          precipProb: raw.hourly.precipitation_probability[i] ?? 0,
          code: raw.hourly.weather_code[i] ?? 0,
        });
      }

      const daily: WeatherDailyPoint[] = raw.daily.time.map((dateIso, idx) => {
        const d = new Date(`${dateIso}T12:00:00Z`);
        const weekdayShort =
          idx === 0
            ? lang === "en"
              ? "Today"
              : "Heute"
            : new Intl.DateTimeFormat(locale, {
                weekday: "short",
                timeZone: "UTC",
              })
                .format(d)
                .replace(/\.$/, "");
        const dateShort = new Intl.DateTimeFormat(locale, {
          day: "2-digit",
          month: "2-digit",
          timeZone: "UTC",
        }).format(d);

        return {
          dateIso,
          weekdayShort,
          dateShort,
          code: raw.daily.weather_code[idx] ?? 0,
          tempMin: raw.daily.temperature_2m_min[idx] ?? 0,
          tempMax: raw.daily.temperature_2m_max[idx] ?? 0,
          precipProbMax: raw.daily.precipitation_probability_max[idx] ?? 0,
          sunrise: (raw.daily.sunrise[idx] ?? "").slice(11, 16),
          sunset: (raw.daily.sunset[idx] ?? "").slice(11, 16),
        };
      });

      const subParts = [loc.admin1, loc.country].filter(Boolean);

      return {
        locationName: loc.name,
        locationSub: subParts.join(" · "),
        current: {
          temp: raw.current.temperature_2m,
          apparentTemp: raw.current.apparent_temperature,
          code: raw.current.weather_code,
          windSpeed: raw.current.wind_speed_10m,
          humidity: raw.current.relative_humidity_2m,
          isDay: raw.current.is_day !== 0,
        },
        hourly,
        daily,
        fetchedAt: new Date().toISOString(),
      };
    }
  );

  return data;
}
