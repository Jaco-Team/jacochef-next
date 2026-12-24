import { expect, test } from "vitest";
import { salesTooltip } from "@/components/stat_sale/sales/salesTooltip";

const period = { date_start: "2026-01-01", date_end: "2026-12-01" };
const january = {
  label: "янв 2026",
  partial: false,
  date_start: "2026-01-01",
  date_end: "2026-01-31",
  current: { efficiency: 59, orders: 46179, rolls: 153820, pizza: 9937, dishes: 9612 },
  prev_year: { efficiency: 67, orders: 50030, rolls: 167700, pizza: 12400, dishes: 8800 },
  targets: { orders: 63000, rolls: 200000, pizza: 24000, dishes: 16000 },
  progress: { orders: 73.3, rolls: 76.91, pizza: 41.4042, dishes: 60.075 },
  yoy: { efficiency: -12, orders: -8, rolls: -8, pizza: -20, dishes: 9 },
  previous: {
    values: { efficiency: 63, orders: 47600, rolls: 157000, pizza: 11500, dishes: 9612 },
    change: { efficiency: -6, orders: -3, rolls: -2, pizza: -14, dishes: 0 },
  },
};
// Без разметки amCharts и неразрывных пробелов — как текст видит пользователь.
const lines = (options) =>
  salesTooltip({ granularity: "month", period, ...options })
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\u00a0/g, " ")
    .split("\n");

test("shows fact, target and both comparisons", () => {
  expect(lines({ point: january, card: { key: "orders", title: "Заказы" } })).toEqual([
    "янв 2026",
    "Заказы: 46 179",
    "Цель: 63 000 · выполнено 73%",
    "Год назад: 50 030 · г/г −8%",
    "Месяц назад: 47 600 · м/м −3%",
  ]);
});

test("efficiency is explained by rolls and pizza", () => {
  expect(lines({ point: january, card: { key: "efficiency", title: "Эффективность" } })).toEqual([
    "янв 2026",
    "Эффективность: 59%",
    "Роллы: 153 820 из 200 000 · 77%",
    "Пицца: 9 937 из 24 000 · 41%",
    "Год назад: 67% · г/г −12%",
    "Месяц назад: 63% · м/м −6%",
  ]);
});

test("an incomplete month names its real dates and is not compared with a full one", () => {
  const december = {
    ...january,
    label: "дек 2026",
    partial: true,
    date_start: "2026-12-01",
    date_end: "2026-12-31",
    previous: null,
  };
  const result = lines({ point: december, card: { key: "orders", title: "Заказы" } });

  expect(result.slice(0, 2)).toEqual(["дек 2026", "Только за 1 дек 2026"]);
  expect(result.at(-1)).toBe("Год назад: 50 030 · г/г −8%");
});
