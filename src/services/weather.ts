export interface WeatherForecastDay {
  date: string;
  condition: string | null;
  iconUri?: string;
  minTempC: number | null;
  maxTempC: number | null;
  precipitationChance: number | null;
  precipitationType?: string | null;
}

export interface WeatherResult {
  available: boolean;
  provider?: string;
  temperatureC?: number;
  feelsLikeC?: number;
  condition?: string;
  humidity?: number;
  windKmh?: number;
  uvIndex?: number;
  iconUri?: string;
  forecast?: WeatherForecastDay[];
  travelAdvice?: string;
  message?: string;
}

function formatWeatherConditionEnum(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim() || raw === 'TYPE_UNSPECIFIED') {
    return null;
  }
  const cleaned = raw.replace(/_/g, ' ').toLowerCase();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function buildTravelAdvice(tempC: number | undefined, condition: string | undefined): string {
  const cond = (condition || '').toLowerCase();
  if (cond.includes('rain') || cond.includes('storm') || cond.includes('shower')) {
    return 'Rain is expected. Prioritize indoor museums, covered markets, and pack a compact waterproof shell.';
  }
  if (tempC !== undefined && tempC >= 29) {
    return 'Warm conditions ahead. Schedule outdoor walking tours early in the morning and stay hydrated.';
  }
  if (tempC !== undefined && tempC <= 8) {
    return 'Cool weather expected. Pack layered thermal wear and plan cozy midday café breaks.';
  }
  return 'Favorable conditions for outdoor sightseeing, walking routes, and scenic viewpoints.';
}

const weatherCache = new Map<string, { expiresAt: number; data: WeatherResult }>();
const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_WEATHER_CACHE_SIZE = 120;

function getCachedWeather(cacheKey: string): WeatherResult | null {
  const entry = weatherCache.get(cacheKey);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    weatherCache.delete(cacheKey);
    return null;
  }
  return entry.data;
}

function setCachedWeather(cacheKey: string, data: WeatherResult): void {
  if (!data.available) return;
  if (weatherCache.size >= MAX_WEATHER_CACHE_SIZE) {
    const oldestKey = weatherCache.keys().next().value;
    if (oldestKey !== undefined) weatherCache.delete(oldestKey);
  }
  weatherCache.set(cacheKey, {
    expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    data,
  });
}

export async function fetchLocationWeather(lat: number, lng: number): Promise<WeatherResult> {
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCachedWeather(cacheKey);
  if (cached) return cached;

  const gmpKey = process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
  const openWeatherKey = process.env.OPENWEATHER_API_KEY;

  if (gmpKey) {
    try {
      const currentUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
      currentUrl.searchParams.append('key', gmpKey);
      currentUrl.searchParams.append('location.latitude', String(lat));
      currentUrl.searchParams.append('location.longitude', String(lng));

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      let currentRes: globalThis.Response;
      try {
        currentRes = await fetch(currentUrl.toString(), {
          method: 'GET',
          headers: {
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }

      if (currentRes.ok) {
        const data = (await currentRes.json()) as any;
        const tempC = typeof data?.temperature?.degrees === 'number' ? data.temperature.degrees : undefined;
        const feelsLikeC =
          typeof data?.feelsLikeTemperature?.degrees === 'number'
            ? data.feelsLikeTemperature.degrees
            : undefined;
        const condition =
          data?.weatherCondition?.description?.text ||
          formatWeatherConditionEnum(data?.weatherCondition?.type) ||
          undefined;
        const humidity = typeof data?.relativeHumidity === 'number' ? data.relativeHumidity : undefined;
        const windKmh = typeof data?.wind?.speed?.value === 'number' ? data.wind.speed.value : undefined;
        const uvIndex = typeof data?.uvIndex === 'number' ? data.uvIndex : undefined;
        const iconBase = data?.weatherCondition?.iconBaseUri;
        const iconUri = iconBase ? `${iconBase}.png` : undefined;

        let forecast: WeatherForecastDay[] = [];
        try {
          const forecastUrl = new URL('https://weather.googleapis.com/v1/forecast/days:lookup');
          forecastUrl.searchParams.append('key', gmpKey);
          forecastUrl.searchParams.append('location.latitude', String(lat));
          forecastUrl.searchParams.append('location.longitude', String(lng));
          forecastUrl.searchParams.append('days', '5');
          forecastUrl.searchParams.append('pageSize', '5');

          const fRes = await fetch(forecastUrl.toString(), {
            method: 'GET',
            headers: {
              'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            },
            signal: AbortSignal.timeout(7000),
          });
          if (fRes.ok) {
            const fJson = (await fRes.json()) as any;
            if (Array.isArray(fJson?.forecastDays)) {
              forecast = fJson.forecastDays.slice(0, 5).map((day: any) => {
                const d = day?.displayDate;
                const dateStr = d
                  ? `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`
                  : '';
                const slot =
                  day?.daytimeForecast || day?.fullDayForecast || day?.nighttimeForecast;
                const condObj =
                  slot?.weatherCondition ||
                  day?.daytimeForecast?.weatherCondition ||
                  day?.fullDayForecast?.weatherCondition ||
                  day?.nighttimeForecast?.weatherCondition ||
                  day?.weatherCondition;

                const mappedCondition =
                  condObj?.description?.text ||
                  formatWeatherConditionEnum(condObj?.type) ||
                  null;

                const dayIconBase = condObj?.iconBaseUri;
                const validDayIcon =
                  typeof dayIconBase === 'string' &&
                  dayIconBase.startsWith('https://') &&
                  !dayIconBase.endsWith('not_available')
                    ? `${dayIconBase}.png`
                    : undefined;

                const precipObj =
                  day?.daytimeForecast?.precipitation ||
                  day?.fullDayForecast?.precipitation ||
                  day?.nighttimeForecast?.precipitation ||
                  day?.precipitation;

                const precipitationChance =
                  typeof precipObj?.probability?.percent === 'number'
                    ? precipObj.probability.percent
                    : typeof precipObj?.percent === 'number'
                      ? precipObj.percent
                      : typeof precipObj?.probability === 'number'
                        ? precipObj.probability
                        : null;

                const rawPrecipType = precipObj?.probability?.type || precipObj?.type;
                const precipitationType =
                  typeof rawPrecipType === 'string' &&
                  rawPrecipType !== 'PRECIPITATION_TYPE_UNSPECIFIED' &&
                  rawPrecipType !== 'NONE'
                    ? formatWeatherConditionEnum(rawPrecipType)
                    : null;

                return {
                  date: dateStr,
                  condition: mappedCondition,
                  iconUri: validDayIcon,
                  minTempC:
                    typeof day?.minTemperature?.degrees === 'number' ? day.minTemperature.degrees : null,
                  maxTempC:
                    typeof day?.maxTemperature?.degrees === 'number' ? day.maxTemperature.degrees : null,
                  precipitationChance,
                  precipitationType,
                };
              });
            }
          }
        } catch {
          // Daily forecast optional if current conditions succeeded
        }

        const result: WeatherResult = {
          available: true,
          provider: 'Google Maps Weather API',
          temperatureC: tempC,
          feelsLikeC,
          condition,
          humidity,
          windKmh,
          uvIndex,
          iconUri:
            typeof iconBase === 'string' &&
            iconBase.startsWith('https://') &&
            !iconBase.endsWith('not_available')
              ? iconUri
              : undefined,
          forecast,
          travelAdvice: buildTravelAdvice(tempC, condition),
        };
        setCachedWeather(cacheKey, result);
        return result;
      }
    } catch {
      // Fall through to secondary provider check
    }
  }

  if (openWeatherKey) {
    try {
      const owUrl = new URL('https://api.openweathermap.org/data/2.5/weather');
      owUrl.searchParams.append('lat', String(lat));
      owUrl.searchParams.append('lon', String(lng));
      owUrl.searchParams.append('units', 'metric');
      owUrl.searchParams.append('appid', openWeatherKey);

      const res = await fetch(owUrl.toString(), { signal: AbortSignal.timeout(7000) });
      if (res.ok) {
        const data = (await res.json()) as any;
        const tempC = typeof data?.main?.temp === 'number' ? Math.round(data.main.temp * 10) / 10 : undefined;
        const feelsLikeC =
          typeof data?.main?.feels_like === 'number'
            ? Math.round(data.main.feels_like * 10) / 10
            : undefined;
        const condition = data?.weather?.[0]?.description || 'Clear';
        const humidity = typeof data?.main?.humidity === 'number' ? data.main.humidity : undefined;
        const windKmh =
          typeof data?.wind?.speed === 'number' ? Math.round(data.wind.speed * 3.6) : undefined;

        const result: WeatherResult = {
          available: true,
          provider: 'OpenWeatherMap',
          temperatureC: tempC,
          feelsLikeC,
          condition,
          humidity,
          windKmh,
          forecast: [],
          travelAdvice: buildTravelAdvice(tempC, condition),
        };
        setCachedWeather(cacheKey, result);
        return result;
      }
    } catch {
      // Fall through to unavailable state
    }
  }

  return {
    available: false,
    message:
      'Live weather data is currently unavailable. Configure Google Maps Weather API or OPENWEATHER_API_KEY in server secrets to display real-time forecasts.',
  };
}
