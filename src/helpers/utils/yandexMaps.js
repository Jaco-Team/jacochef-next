export const YANDEX_MAPS_API_KEY = process.env.NEXT_PUBLIC_YANDEX_MAPS_API_KEY?.trim() || "";
export const YANDEX_SUGGEST_API_KEY = process.env.NEXT_PUBLIC_YANDEX_SUGGEST_API_KEY?.trim() || "";

export function getYandexMapsScriptUrl(apiKey, coordOrder) {
  if (!apiKey) return "";

  const params = new URLSearchParams({ apikey: apiKey, lang: "ru_RU" });
  if (coordOrder) params.set("coordorder", coordOrder);
  return `https://api-maps.yandex.ru/2.1/?${params}`;
}

export const YANDEX_MAPS_SCRIPT_URL = getYandexMapsScriptUrl(YANDEX_MAPS_API_KEY);
