import { create } from "zustand";

import { delivery_types, order_types_all } from "./config";

/** Справочники страницы CRM и последние применённые фильтры списка клиентов. */
export const useCrmStore = create((set) => ({
  module_name: "",
  is_load: false,
  access: null,

  cities: [],
  points: [],
  all_items: [],

  points_history: [],
  // Без периода показываем клиентов за всё время.
  date_start: null,
  date_end: null,
  number: "",
  phone: "",
  mail: "",
  gender: {},
  type_client: {},
  segment: {},
  day_last: 0,
  day_first: 0,
  orders_count: 0,
  promo: "",
  promo_dr: false,
  promo_check: false,
  order_utm: "",
  order_types: order_types_all,
  delivery_type: delivery_types,
  categories: [],
  items: [],
  sum_from: 0,
  sum_to: 0,

  update: (patch) => set(patch),
}));
