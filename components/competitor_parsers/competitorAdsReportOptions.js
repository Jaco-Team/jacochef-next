import dayjs from "dayjs";

export const REGIONS = [
  { id: 51, name: "Самара" },
  { id: 240, name: "Тольятти" },
];
export const DEVICES = [
  { id: "desktop", name: "Компьютер" },
  { id: "mobile", name: "Телефон" },
];
export const PROVIDERS = [
  { id: "yandex_search_api", name: "Yandex Search API (по тарифу Яндекса)" },
  { id: "browser_import", name: "Ручной браузер (экспериментальный)" },
];
export const STATUS = {
  queued: "В очереди",
  running: "Выполняется",
  success_with_ads: "Собран с объявлениями",
  success_no_ads: "Объявления не обнаружены в этом сборе",
  captcha: "Капча",
  incomplete: "Неполный сбор",
  error: "Ошибка",
};
export const stamp = (value) =>
  value && dayjs(value).isValid() ? dayjs(value).format("DD.MM.YYYY HH:mm") : "—";
export const text = (value) => (value == null || value === "" ? "—" : String(value));
