export const moduleName = "journal_of_work_of_bactericidal_lamps";
export const moduleTitle = "Журнал учета работы бактерицидных ламп";
export const baseUrl = `http://chef.test/api/${moduleName}`;

export const points = [
  { id: 6, name: "Тольятти, Цветной 1" },
  { id: 16, name: "Тестовое кафе" },
];

export function bootstrap(access = { export_excel_access: 1 }) {
  return { point_list: structuredClone(points), module_info: { name: moduleTitle }, access };
}

export function journal(point = points[0], overrides = {}) {
  const isFirst = point.id === points[0].id;
  const lamp = {
    id: isFirst ? 1 : 21,
    number: 1,
    name: isFirst ? "ОУФ6-08" : "РБ-18-Я-ФП",
    resource: 8000,
    place: isFirst ? "участок суши и пиццы" : "кухня",
    is_active: 1,
    svod: "1:00",
  };
  return {
    st: true,
    list: [lamp],
    active_lamp: [
      {
        date: "2026-11-11",
        manager: "Менеджер смены",
        lamps: [
          {
            id: isFirst ? 158 : 258,
            lamp_id: lamp.id,
            date: "2026-11-11",
            time_start: "2026-11-11 22:30",
            time_end: "2026-11-11 23:30",
            only_time_start: "22:30",
            only_time_end: "23:30",
            active_sec: 3600,
            diff: "1:00",
          },
        ],
      },
    ],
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
