export const baseUrl = "http://chef.test/api/cafe_performance";
export const points = [
  { id: 1, name: "Тольятти, Ленинградская 47", base: "jaco_rolls_1" },
  { id: 2, name: "Тольятти, Ворошилова 12а", base: "jaco_rolls_2" },
];
export const sharedFilters = {
  date_start: "2026-09-01",
  date_end: "2026-09-02",
  period_type: "custom",
  point_list: points,
};
export const config = {
  can_view: true,
  permission: "contest_view",
  point_ids: [1, 2, 3, 6],
  nominations: [
    { id: "kitchen_load", name: "Король кухни" },
    { id: "quality", name: "Безупречность в работе" },
    { id: "manager_speed", name: "Скорость и точность" },
    { id: "courier", name: "Мастер логистики" },
  ],
  period: { date_start: "2026-09-01", date_end: "2026-12-31", current_end: "2026-12-07" },
};

export function participant(extra = {}) {
  return {
    point_id: 1,
    point_name: points[0].name,
    employee_id: 7,
    employee_name: "Иванов Иван",
    role: "Повар",
    role_ids: [5],
    rank: 8,
    eligibility: "eligible",
    data_status: "complete",
    reason: "",
    metrics: {
      cook_seconds: 98100,
      worked_seconds: 196200,
      workload_min_per_hour: 30,
      worked_days: 2,
    },
    ...extra,
  };
}
export function metadata(extra = {}) {
  return {
    nomination: "kitchen_load",
    requested_period: { date_start: "2026-09-01", date_end: "2026-09-02" },
    calculated_period: { date_start: "2026-09-01", date_end: "2026-09-02" },
    timezone: "Europe/Samara",
    calculated_at: "2026-12-07T10:00:00+04:00",
    source_updated_at: "2026-12-03 20:00:00",
    data_checked_through: "2026-09-02",
    rules_version: "contest-test-v1",
    rules_confirmed: true,
    is_preliminary: false,
    warnings: [],
    source_status: { cook_days: true, cook_hours: true },
    points: points.map((point) => ({
      point_id: point.id,
      point_name: point.name,
      data_status: "complete",
      participants_count: 1,
      is_preliminary: false,
      warnings: [],
      available_period: { date_start: "2026-09-01", date_end: "2026-09-02" },
    })),
    ...extra,
  };
}
export function list(extra = {}) {
  const rows = extra.rows || [participant()];
  return {
    st: true,
    rows,
    pagination: { page: 1, per_page: Math.max(1, rows.length), total: rows.length },
    ...extra,
    meta: { ...metadata(), all_participants: true, ...extra.meta },
  };
}
export function legacyList(extra = {}) {
  return {
    ...list(extra),
    pagination: extra.pagination || {
      page: 1,
      per_page: 200,
      total: (extra.rows || [participant()]).length,
    },
    meta: { ...metadata(), ...extra.meta, all_participants: false },
  };
}
export function details(extra = {}) {
  const hour = {
    date: "2026-09-01",
    work_hour: 10,
    employee_id: 7,
    stage1_sec: 98100,
    stage2_sec: 0,
    pizza3_sec: 0,
    mentor1_sec: 0,
    mentor2_sec: 0,
    mentor_pizza3_sec: 0,
    worked_sec: null,
    load_status: "partial",
    hours_status: "partial",
  };
  return {
    st: true,
    summary: participant(),
    days: [
      {
        date: "2026-09-01",
        cook_seconds: 98100,
        worked_seconds: null,
        workload_min_per_hour: null,
        load_status: "partial",
        hours_status: "partial",
        hours: [hour],
      },
    ],
    shifts: [
      {
        day_id: 10,
        point_id: 1,
        date: "2026-09-01",
        user_id: 7,
        app_id: 5,
        new_app: 0,
        min: 480,
        smena_id: 11,
        recorded_intervals: [
          {
            point_id: 1,
            user_id: 7,
            date: "2026-09-01",
            app_id: 5,
            smena_id: 11,
            time_start: "10:00:00",
            time_end: "18:00:00",
          },
        ],
        role_history: [],
      },
    ],
    rows: [hour],
    events: [],
    unclassified_events: [],
    pagination: { page: 1, per_page: 50, total: 1 },
    meta: metadata(),
    ...extra,
  };
}
export function bootstrap(canView = true) {
  return {
    st: true,
    module_info: { name: "Инфографика кафе" },
    points,
    access: { contest_view: canView ? 1 : 0 },
    categories: [],
    stage_types: [],
    order_types: [],
    defaults: { ...sharedFilters, period_label: "01.09.2026 - 02.09.2026" },
    period_presets: [
      {
        period_type: "custom",
        date_start: "2026-09-01",
        date_end: "2026-09-02",
        period_label: "01.09.2026 - 02.09.2026",
      },
      { period_type: "day", date_start: "2026-09-02", date_end: "2026-09-02" },
      { period_type: "week", date_start: "2026-08-31", date_end: "2026-09-06" },
      { period_type: "month", date_start: "2026-09-01", date_end: "2026-09-30" },
    ],
    contest: { ...config, can_view: canView },
  };
}
export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
export function uiContest(extra = {}) {
  return {
    config,
    canView: true,
    active: true,
    canLoadParticipants: true,
    draft: { nomination: "kitchen_load", employee_id: null },
    applied: { ...sharedFilters, nomination: "kitchen_load", employee_id: null },
    data: list(),
    loading: false,
    error: "",
    dirty: false,
    page: 0,
    perPage: 50,
    sortBy: "rank",
    sortDir: "asc",
    participants: { options: [], loading: false, error: "", loaded: false },
    closeParticipants: () => {},
    detail: {
      open: false,
      employee: null,
      data: null,
      loading: false,
      error: "",
      page: 0,
      perPage: 50,
      date: null,
    },
    ...extra,
  };
}
