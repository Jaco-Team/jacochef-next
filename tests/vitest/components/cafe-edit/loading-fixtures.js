export const points = [
  { id: 11, city_id: 101, name: "Кафе Север" },
  { id: 22, city_id: 202, name: "Кафе Центр" },
  { id: 33, city_id: 303, name: "Кафе Юг" },
];

export function bootstrap(overrides = {}) {
  return {
    module_info: { name: "Управление кафе" },
    acces: { organization_point: "Организация", organization_point_view: 1 },
    points: structuredClone(points),
    ...overrides,
  };
}

export function cafeDetails(point = points[0], overrides = {}) {
  return {
    point_info: {
      id: point.id,
      city_id: point.city_id,
      addr: `Адрес ${point.id}`,
      raion: `Район ${point.id}`,
      organization: `Организация ${point.id}`,
      inn: `ИНН ${point.id}`,
      ogrn: `ОГРН ${point.id}`,
      kpp: `КПП ${point.id}`,
      full_addr: `Полный адрес ${point.id}`,
      sort: point.id,
      manager_id: point.id + 1000,
      manager_name: `Управляющий ${point.id}`,
      point_unload_time: "",
      point_unload_week_day: "",
    },
    upr_list: [],
    cities: points.map((item) => ({ id: item.city_id, name: `Город ${item.city_id}` })),
    zone: [{ id: point.id, is_active: 1 }],
    other_zones: [],
    point_info_hist: [],
    point_rate_hist: [{ id: point.id }],
    point_pay_hist: [],
    point_sett_hist: [],
    point_zone_hist: [{ id: point.id }],
    point_sett_driver_hist: [],
    kkt_info_active: [{ id: point.id, fn: `ФН ${point.id}` }],
    kkt_info_none_active: [],
    kkt_info_hist: [{ id: point.id }],
    reason_list: [{ id: point.id, name: `Причина ${point.id}` }],
    ...overrides,
  };
}

export function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
