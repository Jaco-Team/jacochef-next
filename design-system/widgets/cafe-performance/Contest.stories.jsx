import { useEffect, useRef, useState } from "react";
import { Box } from "@mui/material";
import { JacoButton } from "@/design-system/shared/ui";
import PageFilters from "@/components/bi/cafe_performance/components/PageFilters";
import ContestTab from "@/components/bi/cafe_performance/tabs/ContestTab";
import ContestOrderEvidence from "@/components/bi/cafe_performance/components/ContestOrderEvidence";
import ManagerOrderEvidence from "@/components/bi/cafe_performance/components/ManagerOrderEvidence";
import CourierOrderEvidence from "@/components/bi/cafe_performance/components/CourierOrderEvidence";
import OrderDetailsModal from "@/components/shared/order/OrderDetailsModal";
import {
  buildContestParticipants,
  buildContestRelativePeriod,
  sortContestRows,
} from "@/components/bi/cafe_performance/contest/model";

export default {
  title: "Chef Design System/Widgets/Cafe Performance/Конкурс",
  component: ContestTab,
  parameters: { layout: "padded" },
};

const noop = () => {};
const nominations = [
  { id: "kitchen_load", name: "Король кухни" },
  { id: "quality", name: "Безупречность в работе" },
  { id: "manager_speed", name: "Скорость и точность" },
  { id: "courier", name: "Мастер логистики" },
];
const employee = {
  point_id: 1,
  point_name: "Тольятти, Ленинградская 47",
  employee_id: 501,
  employee_name: "Иванов Иван",
  role: "Повар",
  rank: 1,
  eligibility: "eligible",
  data_status: "complete",
  reason: "",
  metrics: {
    cook_seconds: 18000,
    worked_seconds: 43200,
    workload_min_per_hour: 25,
    worked_days: 2,
    confirmed_errors: 0,
    confirmed_remarks: 0,
    responsible_days: 2,
    measured_orders: 120,
    orders_over_40: 1,
    handoff_avg_seconds: 1200,
    delivered_orders: 120,
    waiting_remarks: 0,
  },
};
const point = {
  point_id: 1,
  point_name: employee.point_name,
  data_status: "complete",
  participants_count: 1,
  is_preliminary: false,
  available_period: { date_start: "2026-09-01", date_end: "2026-09-02" },
  warnings: [],
};
const applied = {
  date_start: "2026-09-01",
  date_end: "2026-09-02",
  point_list: [{ id: 1 }],
  nomination: "kitchen_load",
  employee_id: null,
};
function fixture(overrides = {}) {
  return {
    canView: true,
    active: true,
    canLoadParticipants: true,
    config: {
      nominations,
      point_ids: [1],
      period: { date_start: "2026-09-01", current_end: "2026-09-02" },
    },
    applied,
    draft: { nomination: "kitchen_load", employee_id: null },
    page: 0,
    perPage: 50,
    sortBy: "rank",
    sortDir: "asc",
    dirty: false,
    loading: false,
    error: "",
    participants: {
      options: buildContestParticipants([employee]),
      loading: false,
      loaded: true,
      error: "",
    },
    data: {
      rows: [employee],
      pagination: { page: 1, per_page: 50, total: 1 },
      meta: {
        requested_period: applied,
        calculated_period: applied,
        timezone: "Europe/Samara",
        calculated_at: "2026-09-03T10:00:00+04:00",
        rules_version: "contest-v1",
        rules_confirmed: true,
        source_updated_at: "2026-09-03 09:00:00",
        is_preliminary: false,
        points: [point],
        warnings: [],
      },
    },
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
    changeNomination: noop,
    changeEmployee: noop,
    loadParticipants: noop,
    closeParticipants: noop,
    apply: noop,
    retry: noop,
    changePage: noop,
    changeSort: noop,
    openDetails: noop,
    closeDetails: noop,
    changeDetailDate: noop,
    changeDetailPage: noop,
    retryDetails: noop,
    ...overrides,
  };
}
function Canvas({ contest, onOrderOpen = noop }) {
  return (
    <Box sx={{ maxWidth: 1400 }}>
      <ContestTab
        contest={contest}
        onOrderOpen={onOrderOpen}
      />
    </Box>
  );
}

const podiumNames = ["Морозов К. Г.", "Белов А. В.", "Осин А. С.", "Ким С. В.", "Крылов Д. Т.", "Ильин А. А."];
const podiumPeriod = { date_start: "2026-11-18", date_end: "2026-12-16" };

function podiumRow(nomination, index) {
  const courier = nomination === "courier";
  const manager = nomination === "manager_speed";
  const kitchen = nomination === "kitchen_load";
  const errors = !kitchen && !manager && index === 5 ? 2 : 0;
  const shortfall = !manager && index === 5;
  const days = [24, 21, 19, 17, 15, 14][index];
  const load = [47.6, 45.5, 44.55, 39.25, 32.1, 23.5][index];
  const responsible = [8, 7, 5, 4, 2, 3][index];
  const metrics = {
    courier: {
      delivered_orders: [604, 482, 450, 438, 368, 440][index],
      confirmed_errors: errors,
      waiting_remarks: null,
      worked_days: days,
    },
    kitchen_load: {
      cook_seconds: Math.round(load * days * 8 * 60),
      worked_seconds: days * 8 * 3600,
      workload_min_per_hour: load,
      worked_days: days,
    },
    manager_speed: {
      responsible_days: responsible,
      measured_orders: responsible * 10,
      orders_over_40: [1, 2, 2, 2, 1, 2][index],
      handoff_avg_seconds: 1200,
    },
    quality: { confirmed_errors: errors, worked_days: days },
  };
  if (!manager) {
    const months = [
      { month: "2026-09", seconds: 96 * 3600, vacation_days: 6, vacation_shift_dates: ["2026-09-10", "2026-09-12"], status: "met" },
      { month: "2026-10", seconds: shortfall ? 144 * 3600 - 60 : 147 * 3600, vacation_days: 2, status: shortfall ? "shortfall" : "met" },
      { month: "2026-11", seconds: 180 * 3600, vacation_days: 0, status: "met" },
      { month: "2026-12", seconds: 92 * 3600, vacation_days: 0, status: "open" },
    ];
    metrics[nomination].participation_months = months.map((month) => ({
      vacation_shift_dates: [],
      ...month,
      vacation_seconds: month.vacation_days * 12 * 3600,
      qualifying_seconds: month.seconds + month.vacation_days * 12 * 3600,
    }));
    metrics[nomination].participation_seconds = months.reduce((sum, item) => sum + item.seconds, 0);
  }
  return {
    ...employee,
    employee_id: employee.employee_id + index,
    employee_name: podiumNames[index],
    role: courier ? "Курьер" : manager ? "Менеджер" : "Повар",
    rank: shortfall ? null : manager ? [1, 2, 3, 4, 4, 6][index] : index + 1,
    eligibility: shortfall ? "ineligible" : courier ? "pending" : "eligible",
    data_status: courier ? "pending" : "complete",
    reason: [
      errors && "Есть подтверждённые ошибки.",
      shortfall && "Октябрь 2026 г. — отработано 143 ч 59 мин, отпуск 24 ч, зачтено 167 ч 59 мин, для участия нужно не менее 168 ч.",
    ].filter(Boolean).join(" "),
    metrics: metrics[nomination],
  };
}

function podiumDetail(summary, meta, date, { page, perPage }) {
  const { metrics } = summary;
  const count = metrics.worked_days ?? metrics.responsible_days;
  const rows = [];
  const days = Array.from({ length: count }, (_, day) => {
    const date = new Date(Date.parse(podiumPeriod.date_start) + day * 86400000).toISOString().slice(0, 10);
    if (meta.nomination === "kitchen_load") {
      const load = Math.round(metrics.workload_min_per_hour * 60);
      const hours = Array.from({ length: 8 }, (_, hour) => ({
        date, work_date: date, employee_id: summary.employee_id, work_hour: hour + 10,
        stage1_sec: load - 900, stage2_sec: 600, pizza3_sec: 120,
        mentor1_sec: 180, mentor2_sec: 0, mentor_pizza3_sec: 0, worked_sec: 3600,
        load_status: "complete", hours_status: "complete",
      }));
      rows.push(...hours);
      return { date, hours, cook_seconds: load * 8, worked_seconds: 28800, workload_min_per_hour: metrics.workload_min_per_hour };
    }
    if (meta.nomination === "quality")
      return { date, confirmed_errors: day === 0 ? metrics.confirmed_errors : 0 };
    const courier = meta.nomination === "courier";
    const total = metrics.delivered_orders ?? metrics.measured_orders;
    const amount = Math.floor(total / count) + Number(day < total % count);
    const long = day < metrics.orders_over_40;
    for (let index = 0; index < amount; index++) {
      const order = { date, order_id: rows.length + 1001, order_number: String(rows.length + 1001) };
      const minutes = long && index === 0 ? 47 : long && index <= 3 ? 11 : 20;
      rows.push(courier ? { ...order, kind: "delivery", given_time_present: true } : {
        ...order,
        created_at: date + " 12:00:00", given_at: date + " 12:" + minutes + ":00",
        over_40: minutes > 40, over_40_duration_seconds: minutes * 60,
        handoff_seconds: minutes * 60, long_candidate: true, preorder: false,
        assignment_source: "main_user_day",
      });
    }
    return courier
      ? { date, delivered_orders: amount }
      : { date, measured_orders: amount, orders_over_40: Number(long), handoff_avg_seconds: 1200 };
  });
  const matches = (item) => !date || item.date === date;
  const events = matches(days[0]) ? Array.from({ length: metrics.confirmed_errors ?? 0 }, (_, index) => ({
    source: "err_order_price_users", kind: "error", event_id: index + 1, quantity: 1,
    name: "Перепутали позиции", order_id: 1001 + index, order_number: String(1001 + index),
    event_date: days[0].date, confirmed_at: days[0].date + " 18:00:00",
  })) : [];
  const quality = meta.nomination === "quality";
  if (quality) {
    for (const event of events) rows.push({ ...event, date: event.event_date, events: [event] });
  }
  const visible = rows.filter(matches);
  const orders = ["courier", "manager_speed"].includes(meta.nomination);
  return {
    open: true, date, page, perPage, employee: summary,
    periodDays: meta.nomination === "courier" ? days : undefined,
    violations: meta.nomination === "manager_speed" ? visible.filter((item) => item.over_40) : undefined,
    data: {
      summary, meta: { ...meta, all_orders: orders },
      days: days.filter((day) => matches(day) && (!quality || day.confirmed_errors > 0)),
      rows: orders ? visible.slice(page * perPage, (page + 1) * perPage) : visible,
      pagination: { page: page + 1, per_page: perPage, total: visible.length },
      shifts: days.filter(matches).map((item, index) => ({
        day_id: index + 1, date: item.date, min: 480,
        recorded_intervals: [{ time_start: "10:00:00", time_end: "18:00:00" }], role_history: [],
      })),
      events,
      unclassified_events: [],
    },
  };
}

export const Podium = () => {
  const [filters, setFilters] = useState({ nomination: "courier", employee_id: null });
  const [draft, setDraft] = useState(filters);
  const [selected, setSelected] = useState(null);
  const [date, setDate] = useState(null);
  const [order, setOrder] = useState(null);
  const [sort, setSort] = useState({ sortBy: "rank", sortDir: "asc" });
  const [paging, setPaging] = useState({ page: 0, perPage: 50 });
  const { nomination, employee_id } = filters;
  const all = podiumNames.map((_, index) => podiumRow(nomination, index));
  const rows = all.filter((row) => employee_id == null || row.employee_id === employee_id);
  const requested = { ...applied, ...filters, ...podiumPeriod, date_end: "2026-12-17" };
  const contest = fixture({
    ...sort, draft, applied: requested, dirty: filters !== draft,
    changeNomination: (nomination) => setDraft({ nomination, employee_id: null }),
    changeEmployee: (employee_id) => setDraft({ ...draft, employee_id }),
    changeSort: (sortBy, sortDir) => setSort({ sortBy, sortDir }),
    openDetails: (row) => {
      setSelected(row);
      setDate(null);
      setPaging({ page: 0, perPage: 50 });
    },
    closeDetails: () => setSelected(null),
    changeDetailDate: (value) => {
      setDate(value);
      setPaging({ ...paging, page: 0 });
    },
    changeDetailPage: (page, perPage = paging.perPage) => setPaging({ page, perPage }),
  });
  const warnings = nomination === "courier" ? [{
    point_id: 1, code: "remark_coverage_unconfirmed", date: null,
    message: "Полнота учёта замечаний об ожидании не подтверждена.",
  }] : [];
  const meta = {
    ...contest.data.meta, nomination, warnings, requested_period: requested, calculated_period: podiumPeriod,
    ...(nomination !== "manager_speed" && {
      participation: { mode: "monthly", min_hours: 168, vacation_hours_per_day: 12, date_start: "2026-09-01", date_end: requested.date_end },
    }),
    calculated_at: "2026-12-17T19:04:00+04:00", source_updated_at: "2026-12-17 19:00:00",
    is_preliminary: true, all_participants: true, quality_remarks_included: false,
    points: [{
      ...point, participants_count: all.length, ranked_count: all.filter((row) => row.rank != null).length,
      is_preliminary: true, warnings, available_period: podiumPeriod, calculated_period: podiumPeriod,
    }],
  };
  contest.config.period.current_end = requested.date_end;
  contest.participants.options = buildContestParticipants(all);
  contest.data = {
    rows: sortContestRows(rows, sort.sortBy, sort.sortDir), meta,
    pagination: { page: 1, per_page: rows.length, total: rows.length },
  };
  if (selected) contest.detail = podiumDetail(selected, meta, date, paging);
  return (
    <>
      {contest.dirty && (
        <JacoButton onClick={() => setFilters(draft)} sx={{ mb: 2 }}>Показать</JacoButton>
      )}
      <Canvas contest={contest} onOrderOpen={setOrder} />
      {order && (
        <OrderDetailsModal
          open
          onClose={() => setOrder(null)}
          orderNumber={String(order.order_id)}
          order={{ order: { order_id: order.order_id, sum_order: 200 }, order_items: [] }}
          contextContent={
            order.qualityEvents ? <ContestOrderEvidence events={order.qualityEvents} />
              : order.managerOrder ? <ManagerOrderEvidence order={order.managerOrder} />
              : <CourierOrderEvidence order={order.courierEvidence} />
          }
          hideIntercom
          hideCustomerDetails
        />
      )}
    </>
  );
};

export const Complete = () => {
  const [sort, setSort] = useState({ sortBy: "rank", sortDir: "asc" });
  return (
    <Canvas
      contest={fixture({ ...sort, changeSort: (sortBy, sortDir) => setSort({ sortBy, sortDir }) })}
    />
  );
};
export const PeriodVersions = () => {
  const [versions, setVersions] = useState([]);
  const [versionId, select] = useState(null);
  const [employee, setEmployee] = useState(null);
  const [date, setDate] = useState(null);
  const [paging, setPaging] = useState({ page: 0, perPage: 50 });
  const selected = versions.find((item) => item.id === versionId);
  const period = { ...applied, ...podiumPeriod, point_list: [{ id: 1, name: point.point_name }] };
  const rows = [podiumRow("kitchen_load", 0), podiumRow("kitchen_load", 5)];
  const meta = {
    ...fixture().data.meta, nomination: period.nomination, requested_period: period, calculated_period: period,
    participation: { mode: "monthly", min_hours: 168, vacation_hours_per_day: 12, date_start: "2026-09-01", date_end: period.date_end },
    is_preliminary: true, calculated_at: "2026-12-17T19:04:00+04:00",
    points: [{ ...point, participants_count: 2, ranked_count: 1, available_period: period, is_preliminary: true }],
    ...(selected && { version: selected }),
  };
  const contest = fixture({
    applied: { ...period, version_id: versionId },
    versions: {
      key: "period", items: versions, selected, canApprove: false, canCreate: !selected,
      select: (id) => select(id === "live" ? null : Number(id)),
      reload: noop,
      save: (action, reason) => {
        if (action !== "create") return;
        const id = versions.length + 1;
        setVersions([{
          id, version: id, previous_version: id - 1, status: "draft", reason, changes: [],
          cutoff_at: meta.calculated_at, created_at: meta.calculated_at, created_by: 18, rules_version: meta.rules_version,
        }, ...versions]);
        select(id);
      },
    },
    data: { rows, meta, pagination: { page: 1, per_page: 2, total: 2 } },
    openDetails: (row) => { setEmployee(row); setDate(null); setPaging({ page: 0, perPage: 50 }); },
    closeDetails: () => setEmployee(null),
    changeDetailDate: setDate,
    changeDetailPage: (page, perPage) => setPaging({ page, perPage }),
  });
  if (employee) contest.detail = podiumDetail(employee, meta, date, paging);
  return <Canvas contest={contest} />;
};

export const Incomplete = () => {
  const contest = fixture();
  const warning = {
    point_id: 1,
    date: "2026-09-01",
    code: "hours_unconfirmed",
    message: "Отработанное время за период подтверждено не полностью.",
  };
  const rows = [
    employee,
    {
      ...employee,
      employee_id: 502,
      employee_name: "Петров Пётр",
      rank: null,
      eligibility: "pending",
      data_status: "pending",
      metrics: {
        ...employee.metrics,
        worked_seconds: null,
        workload_min_per_hour: null,
        worked_days: null,
      },
      reason:
        "Нет полного подтверждённого отработанного времени. Поварская роль в этот день не подтверждена.",
    },
  ];
  contest.data = {
    ...contest.data,
    rows,
    pagination: { page: 1, per_page: 50, total: rows.length },
    meta: {
      ...contest.data.meta,
      rules_confirmed: false,
      rules_version: "contest-proposal-v1",
      is_preliminary: true,
      points: [
        {
          ...point,
          data_status: "partial",
          participants_count: rows.length,
          is_preliminary: true,
          warnings: [warning],
        },
      ],
      warnings: [
        warning,
        {
          code: "rules_provisional",
          message:
            "Используется предварительная версия правил расчёта; окончательные итоги не утверждены.",
        },
      ],
    },
  };
  contest.participants = {
    options: buildContestParticipants(rows),
    loading: false,
    error: "",
    loaded: true,
  };
  return <Canvas contest={contest} />;
};
export const Empty = () => {
  const contest = fixture();
  contest.data = {
    ...contest.data,
    rows: [],
    pagination: { page: 1, per_page: 50, total: 0 },
    meta: { ...contest.data.meta, points: [{ ...point, participants_count: 0 }] },
  };
  return <Canvas contest={contest} />;
};
export const Loading = () => <Canvas contest={fixture({ loading: true, data: null })} />;
export const Failed = () => (
  <Canvas
    contest={fixture({ error: "Не удалось загрузить рейтинг. Повторите запрос.", data: null })}
  />
);
export const NoAccess = () => <Canvas contest={fixture({ canView: false })} />;
export const ChangedFilters = () => (
  <Box sx={{ maxWidth: 1400 }}>
    <PageFilters
      filters={{
        ...applied,
        point_list: [{ id: 1, name: employee.point_name }],
        period_type: "day",
      }}
      points={[{ id: 1, name: employee.point_name }]}
      contestConfig={{ point_ids: [1] }}
      periodPresets={[{ period_type: "day" }, { period_type: "week" }, { period_type: "month" }]}
      onFilterChange={noop}
      onApply={noop}
    />
    <Box sx={{ mt: 3 }}>
      <ContestTab
        contest={fixture({ dirty: true, draft: { nomination: "courier", employee_id: null } })}
      />
    </Box>
  </Box>
);
export const ZeroAndUnknown = () => {
  const contest = fixture();
  const rows = [
    {
      ...employee,
      metrics: {
        ...employee.metrics,
        cook_seconds: 0,
        worked_seconds: 3600,
        workload_min_per_hour: 0,
        worked_days: 1,
      },
    },
    {
      ...employee,
      employee_id: 502,
      employee_name: "Петров Пётр",
      rank: null,
      eligibility: "pending",
      data_status: "pending",
      reason: "Нет полного подтверждённого отработанного времени.",
      metrics: {
        ...employee.metrics,
        worked_seconds: null,
        workload_min_per_hour: null,
        worked_days: null,
      },
    },
  ];
  contest.data = {
    ...contest.data,
    rows,
    pagination: { page: 1, per_page: 50, total: rows.length },
    meta: {
      ...contest.data.meta,
      is_preliminary: true,
      points: [
        { ...point, participants_count: rows.length, data_status: "partial", is_preliminary: true },
      ],
    },
  };
  return <Canvas contest={contest} />;
};
export const PreliminaryCompleteFacts = () => {
  const contest = fixture();
  contest.data = {
    ...contest.data,
    meta: {
      ...contest.data.meta,
      rules_confirmed: false,
      rules_version: "contest-proposal-v1",
      is_preliminary: true,
      warnings: [{ code: "rules_provisional", message: "Правила расчёта ещё не утверждены." }],
    },
  };
  return <Canvas contest={contest} />;
};
export const ScreenshotUserState = () => {
  const selected = { ...applied, date_start: "2026-12-07", date_end: "2026-12-07" };
  const names = [
    "Иванов Иван",
    "Петров Пётр",
    "Сидоров Сергей",
    "Антонов Артём",
    "Белов Борис",
    "Котов Кирилл",
    "Морозов Михаил",
    "Орлов Олег",
  ];
  const rows = names.map((name, index) => ({
    ...employee,
    employee_id: 501 + index,
    employee_name: name,
    rank: null,
    eligibility: "pending",
    data_status: "pending",
    reason:
      "Нет полного подтверждённого отработанного времени. Данные кафе неполны; подробности приведены в предупреждениях.",
    metrics: {
      cook_seconds: null,
      worked_seconds: null,
      workload_min_per_hour: null,
      worked_days: null,
      recorded_days: 1,
    },
  }));
  const warnings = [
    {
      point_id: 1,
      code: "load_missing",
      date: "2026-12-07",
      message: "Нет подтверждённой нагрузки за день.",
    },
    {
      point_id: 1,
      code: "hours_unconfirmed",
      date: null,
      message: "Отработанное время за период подтверждено не полностью.",
    },
  ];
  const contest = fixture({ applied: selected });
  contest.config = {
    ...contest.config,
    period: { date_start: "2026-09-01", date_end: "2026-12-31", current_end: "2026-12-07" },
  };
  contest.participants = {
    options: buildContestParticipants(rows),
    loading: false,
    error: "",
    loaded: true,
  };
  contest.data = {
    rows,
    pagination: { page: 1, per_page: 50, total: rows.length },
    meta: {
      ...contest.data.meta,
      requested_period: selected,
      calculated_period: null,
      data_checked_through: "2026-12-07",
      calculated_at: "2026-12-07T17:49:00+04:00",
      source_updated_at: null,
      rules_confirmed: false,
      is_preliminary: true,
      points: [
        {
          ...point,
          participants_count: rows.length,
          data_status: "pending",
          is_preliminary: true,
          available_period: null,
          warnings,
        },
      ],
      warnings,
    },
  };
  return <Canvas contest={contest} />;
};
export const LongListAndHumanReadableReasons = () => {
  const selected = { ...applied, date_start: "2026-11-30", date_end: "2026-11-30" };
  const names = [
    "Иванов Алексей Петрович",
    "Петров Иван Сергеевич",
    "Сидорова Анна Павловна",
    "Антонов Артём",
    "Белов Борис",
    "Котов Кирилл",
    "Морозов Михаил",
    "Орлов Олег",
  ];
  const rows = Array.from({ length: 24 }, (_, index) => ({
    ...employee,
    employee_id: 501 + index,
    employee_name: names[index % names.length],
    rank: index + 1,
    metrics: {
      ...employee.metrics,
      cook_seconds: (24 - index) * 900,
      worked_seconds: 43200,
      workload_min_per_hour: (24 - index) * 1.25,
      worked_days: 1,
    },
  }));
  rows[23] = {
    ...rows[23],
    rank: null,
    eligibility: "pending",
    data_status: "pending",
    reason: "Поварская роль в этот день не подтверждена.",
    metrics: {
      ...rows[23].metrics,
      worked_seconds: null,
      workload_min_per_hour: null,
      worked_days: null,
    },
  };
  const warnings = [
    {
      point_id: 1,
      code: "load_partial",
      date: "2026-11-30",
      message:
        "История роли не согласована с рабочей датой и должностью сотрудника Петров Иван Сергеевич. Нет подтверждённых поварских часов для нагрузки сотрудника Иванов Алексей Петрович. Нет подтверждённых поварских часов для нагрузки сотрудника Петров Иван Сергеевич. Нет подтверждённых поварских часов для нагрузки сотрудника Сидорова Анна Павловна.",
    },
    {
      point_id: 1,
      code: "load_partial",
      date: "2026-11-30",
      message:
        "Почасовая нагрузка не совпадает с исходными операциями по сотрудникам, часам и типам.",
    },
  ];
  warnings[0].issues = [
    {
      employee_id: 502,
      employee_name: "Петров Иван Сергеевич",
      message: "История роли не согласована с рабочей датой и должностью.",
    },
    {
      employee_id: 501,
      employee_name: "Иванов Алексей Петрович",
      message: "Нет подтверждённых поварских часов для нагрузки.",
    },
    {
      employee_id: 502,
      employee_name: "Петров Иван Сергеевич",
      message: "Нет подтверждённых поварских часов для нагрузки.",
    },
    {
      employee_id: 503,
      employee_name: "Сидорова Анна Павловна",
      message: "Нет подтверждённых поварских часов для нагрузки.",
    },
    { message: "Дата 30.11.2026; заказ №10; нагрузка 2558 секунд; 38,50 мин/ч." },
  ];
  const contest = fixture({ applied: selected });
  contest.config = {
    ...contest.config,
    period: { date_start: "2026-09-01", date_end: "2026-12-31", current_end: "2026-12-07" },
  };
  contest.participants = {
    options: buildContestParticipants(rows),
    loading: false,
    error: "",
    loaded: true,
  };
  contest.data = {
    rows,
    pagination: { page: 1, per_page: 50, total: rows.length },
    meta: {
      ...contest.data.meta,
      requested_period: selected,
      calculated_period: selected,
      data_checked_through: "2026-11-30",
      calculated_at: "2026-12-07T18:00:00+04:00",
      source_updated_at: "2026-12-04 18:00:00",
      is_preliminary: true,
      points: [
        {
          ...point,
          participants_count: rows.length,
          data_status: "partial",
          is_preliminary: true,
          available_period: selected,
          warnings,
        },
      ],
      warnings,
    },
  };
  return <Canvas contest={contest} />;
};
export const FourCafeFullRatings = () => {
  const cafes = [
    { id: 1, name: "Тольятти, Ленинградская 47" },
    { id: 2, name: "Тольятти, Ворошилова 12а" },
    { id: 3, name: "Тольятти, Матросова 32" },
    { id: 6, name: "Тольятти, Цветной 1" },
  ];
  const surnames = [
    "Иванов",
    "Петров",
    "Сидоров",
    "Антонов",
    "Белов",
    "Котов",
    "Морозов",
    "Орлов",
    "Соколов",
    "Носов",
  ];
  const names = ["Алексей", "Иван", "Сергей", "Артём", "Борис", "Кирилл", "Михаил"];
  const rows = cafes.flatMap((cafe) =>
    Array.from({ length: 69 }, (_, index) => ({
      ...employee,
      point_id: cafe.id,
      point_name: cafe.name,
      employee_id: cafe.id * 1000 + index + 1,
      employee_name: `${surnames[index % surnames.length]} ${names[Math.floor(index / surnames.length)]}`,
      rank: index + 1,
      metrics: {
        ...employee.metrics,
        cook_seconds: (70 - index) * 60,
        worked_seconds: 3600,
        workload_min_per_hour: 70 - index,
        worked_days: 1,
      },
    })),
  );
  const contest = fixture({ applied: { ...applied, point_list: cafes } });
  contest.config = { ...contest.config, point_ids: cafes.map((cafe) => cafe.id) };
  contest.participants = {
    options: buildContestParticipants(rows),
    loading: false,
    error: "",
    loaded: true,
  };
  contest.data = {
    rows,
    pagination: { page: 1, per_page: rows.length, total: rows.length },
    meta: {
      ...contest.data.meta,
      all_participants: true,
      points: cafes.map((cafe) => ({
        ...point,
        point_id: cafe.id,
        point_name: cafe.name,
        participants_count: 69,
      })),
    },
  };
  return <Canvas contest={contest} />;
};
export const Quality = () => {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(null);
  const selected = {
    ...applied,
    nomination: "quality",
    date_start: "2026-11-01",
    date_end: "2026-12-08",
  };
  const calculated = { date_start: "2026-11-01", date_end: "2026-12-03" };
  const summary = { ...employee, rank: 1, eligibility: "eligible" };
  const contest = fixture({
    applied: selected,
    draft: { nomination: "quality", employee_id: null },
    openDetails: () => {
      setDate(null);
      setOpen(true);
    },
    closeDetails: () => setOpen(false),
    changeDetailDate: setDate,
  });
  contest.config = {
    ...contest.config,
    period: { ...contest.config.period, current_end: "2026-12-08" },
  };
  const meta = {
    ...contest.data.meta,
    requested_period: selected,
    calculated_period: calculated,
    quality_remarks_included: false,
    is_preliminary: true,
    calculated_at: "2026-12-08T12:00:00+04:00",
    source_updated_at: "2026-12-03 23:59:00",
    data_checked_through: "2026-12-03",
    points: [
      {
        ...point,
        is_preliminary: true,
        ranked_count: 1,
        calculated_period: calculated,
        available_period: calculated,
      },
    ],
  };
  contest.data = { ...contest.data, rows: [summary], meta };
  const days = ["2026-11-01", "2026-12-03"].map((day) => ({
    date: day,
    confirmed_errors: 0,
    confirmed_remarks: 0,
  }));
  contest.detail = {
    ...contest.detail,
    open,
    date,
    employee: summary,
    data: {
      summary,
      days: days.filter((day) => !date || day.date === date),
      rows: [],
      events: [],
      unclassified_events: [],
      shifts: days
        .filter((day) => !date || day.date === date)
        .map((day, index) => ({
          day_id: index + 1,
          date: day.date,
          min: 480,
          recorded_intervals: [{ time_start: "10:00:00", time_end: "18:00:00" }],
          role_history: [],
        })),
      pagination: { page: 1, per_page: 50, total: 0 },
      meta,
    },
  };
  return <Canvas contest={contest} />;
};
export const QualityDisqualification = () => {
  const contest = fixture({
    applied: { ...applied, nomination: "quality" },
    draft: { nomination: "quality", employee_id: null },
  });
  contest.data = {
    ...contest.data,
    rows: [
      {
        ...employee,
        rank: null,
        eligibility: "ineligible",
        data_status: "partial",
        reason: "Есть подтверждённая персональная ошибка.",
        metrics: { ...employee.metrics, confirmed_errors: 1 },
      },
    ],
    meta: {
      ...contest.data.meta,
      is_preliminary: true,
      points: [{ ...point, data_status: "partial", is_preliminary: true }],
    },
  };
  return <Canvas contest={contest} />;
};

export const QualityCoverageMixed = () => {
  const [sort, setSort] = useState({ sortBy: "rank", sortDir: "asc" });
  const warning = {
    point_id: 1,
    code: "error_coverage_unconfirmed",
    message: "Полнота персонального учёта ошибок не подтверждена.",
  };
  const rows = [
    {
      ...employee,
      employee_name: "Иванов Иван",
      rank: null,
      eligibility: "ineligible",
      data_status: "partial",
      reason: "Есть подтверждённые персональные ошибки или замечания.",
      metrics: { confirmed_errors: 1, confirmed_remarks: 0, worked_days: 4 },
    },
    {
      ...employee,
      employee_id: 502,
      employee_name: "Петров Пётр",
      rank: null,
      eligibility: "ineligible",
      data_status: "partial",
      reason: "Есть подтверждённые персональные ошибки или замечания.",
      metrics: { confirmed_errors: null, confirmed_remarks: 1, worked_days: 3 },
    },
    {
      ...employee,
      employee_id: 503,
      employee_name: "Сидорова Анна",
      rank: null,
      eligibility: "pending",
      data_status: "partial",
      reason: "Нельзя подтвердить отсутствие ошибок и замечаний за весь период.",
      metrics: { confirmed_errors: null, confirmed_remarks: 0, worked_days: 2 },
    },
  ];
  const contest = fixture({
    applied: { ...applied, nomination: "quality" },
    draft: { nomination: "quality", employee_id: null },
    ...sort,
    changeSort: (sortBy, sortDir) => setSort({ sortBy, sortDir }),
  });
  contest.data = {
    rows: sortContestRows(rows, sort.sortBy, sort.sortDir),
    pagination: { page: 1, per_page: 3, total: 3 },
    meta: {
      ...contest.data.meta,
      all_participants: true,
      is_preliminary: true,
      warnings: [warning],
      points: [
        {
          ...point,
          participants_count: 3,
          ranked_count: 0,
          data_status: "partial",
          is_preliminary: true,
          warnings: [warning],
        },
      ],
    },
  };
  contest.participants = {
    options: buildContestParticipants(rows),
    loading: false,
    error: "",
    loaded: true,
  };
  return <Canvas contest={contest} />;
};

function QualityDetailState({ state = "filled", onOrderOpen = noop, additionalWarnings = [] }) {
  const [open, setOpen] = useState(true);
  const [date, setDate] = useState(null);
  const [sort, setSort] = useState({ sortBy: "rank", sortDir: "asc" });
  const incomplete = state === "incomplete";
  const filled = state === "filled";
  const summary = {
    ...employee,
    rank: filled || incomplete ? null : 1,
    data_status: filled || incomplete ? "partial" : "complete",
    eligibility: filled ? "ineligible" : incomplete ? "pending" : "eligible",
    reason: filled
      ? "Есть подтверждённые персональные ошибки или замечания."
      : incomplete
        ? "Нельзя подтвердить отсутствие ошибок и замечаний за весь период."
        : "",
    metrics: {
      worked_days: 2,
      confirmed_errors: incomplete ? null : filled ? 2 : 0,
      confirmed_remarks: incomplete ? null : filled ? 1 : 0,
    },
  };
  const error = {
    source: "err_order_price_users",
    kind: "error",
    event_date: "2026-09-01",
    date: "2026-09-01",
    confirmed_at: "2026-09-02 12:00:00",
    order_id: 1001,
    order_number: "00001",
    quantity: 1,
  };
  const events = filled
    ? [
        { ...error, event_id: 1, name: "Ошибка комплектации" },
        { ...error, event_id: 2, name: "Ошибка приготовления" },
        {
          source: "fines_err",
          kind: "remark",
          event_id: 3,
          name: "Замечание",
          quantity: 1,
          event_date: "2026-09-02",
          date: "2026-09-02",
          confirmed_at: "2026-09-02 15:00:00",
          order_id: 1002,
          order_number: "00002",
        },
      ]
    : [];
  const rows = filled
    ? [
        {
          ...events[0],
          event_id: "order:1001",
          name: "Ошибки заказа",
          quantity: 2,
          events: events.slice(0, 2),
        },
        { ...events[2], events: [events[2]] },
      ]
    : [];
  const days = incomplete
    ? []
    : [
        { date: "2026-09-01", confirmed_errors: filled ? 2 : 0, confirmed_remarks: 0 },
        { date: "2026-09-02", confirmed_errors: 0, confirmed_remarks: filled ? 1 : 0 },
      ];
  const shifts = ["2026-09-02", "2026-09-01"].map((day, index) => ({
    day_id: index + 1,
    date: day,
    min: 480,
    recorded_intervals: [{ time_start: "10:00:00", time_end: "18:00:00" }],
    role_history: [
      { id: index + 1, new_app: 0, role_name: "Повар", date_time_update: `${day} 10:00:00` },
    ],
  }));
  const contest = fixture({
    applied: { ...applied, nomination: "quality" },
    draft: { nomination: "quality", employee_id: null },
    ...sort,
    changeSort: (sortBy, sortDir) => setSort({ sortBy, sortDir }),
    openDetails: () => setOpen(true),
    closeDetails: () => setOpen(false),
    changeDetailDate: setDate,
  });
  const warnings = [
    ...(incomplete
      ? [
          {
            point_id: 1,
            code: "error_coverage_unconfirmed",
            message: "Полнота персонального учёта ошибок не подтверждена.",
          },
        ]
      : []),
    ...additionalWarnings,
  ];
  const meta = {
    ...contest.data.meta,
    nomination: "quality",
    warnings,
    is_preliminary: filled || incomplete,
    data_checked_through: "2026-09-02",
    points: [
      {
        ...point,
        data_status: summary.data_status,
        is_preliminary: filled || incomplete,
        warnings,
      },
    ],
  };
  contest.data = { ...contest.data, rows: [summary], meta };
  const matches = (item) => !date || (item.event_date ?? item.date) === date;
  const visibleRows = rows.filter(matches);
  contest.detail = {
    ...contest.detail,
    open,
    date,
    employee: summary,
    data: {
      summary,
      days: days.filter(matches),
      rows: visibleRows,
      shifts: shifts.filter(matches),
      events: events.filter(matches),
      unclassified_events: [],
      pagination: { page: 1, per_page: 50, total: visibleRows.length },
      meta,
    },
  };
  return (
    <Canvas
      contest={contest}
      onOrderOpen={onOrderOpen}
    />
  );
}
export const QualityDetails = () => <QualityDetailState />;
export const QualityDetailsIncomplete = () => <QualityDetailState state="incomplete" />;
export const QualityDetailsEmpty = () => <QualityDetailState state="empty" />;

export const QualityOrderDetails = ({ loadFailure = false }) => {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!selected) return;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      setLoading(false);
      setError(loadFailure ? "Ошибка получения заказа" : "");
    }, 1800);
    return () => clearTimeout(timer);
  }, [selected, attempt, loadFailure]);
  const report = {
    date_time_desc: "02.09.2026 12:15",
    order_desc: `Сообщение клиента о заказе.\nhttps://example.test/customer-report/${"long-test-segment-without-spaces-".repeat(18)}`,
    text_win:
      "Обращение рассмотрено. Решение записано отдельно от подтверждённых событий конкурса.",
  };
  const order = {
    order: {
      order_id: selected?.order_id,
      type_order: "Доставка",
      type_order_: 1,
      fake_dom: 1,
      time_order: "01.09.2026 12:00",
      sum_order: 200,
    },
    order_items: [{ id: 1, name: "Тестовая позиция", count: 2, price: 100 }],
    err_order: report,
  };
  return (
    <>
      <QualityDetailState
        onOrderOpen={(value) => {
          setLoading(true);
          setError("");
          setSelected(value);
        }}
        additionalWarnings={[
          {
            point_id: 1,
            code: "error_coverage_unconfirmed",
            message: "Полнота персонального учёта ошибок не подтверждена.",
          },
        ]}
      />
      <OrderDetailsModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        order={selected ? order : null}
        orderNumber={selected?.qualityEvents?.[0]?.order_number}
        loading={loading}
        error={error}
        onRetry={() => setAttempt((value) => value + 1)}
        hideIntercom
        collapseOrderItems
        errorContent={
          <ContestOrderEvidence
            events={selected?.qualityEvents}
            report={!loading && !error ? report : null}
          />
        }
      />
    </>
  );
};
QualityOrderDetails.args = { loadFailure: false };

export const Manager = ({ pageFailure = false }) => {
  const [selected, setSelected] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [date, setDate] = useState(null);
  const [sort, setSort] = useState({ sortBy: "rank", sortDir: "asc" });
  const [paging, setPaging] = useState({
    page: 0,
    perPage: 25,
    pageLoading: false,
    pageError: "",
    requestedPage: null,
    requestedPerPage: null,
  });
  const pagingTimer = useRef(null);
  useEffect(() => () => clearTimeout(pagingTimer.current), []);
  useEffect(() => {
    if (!selectedOrder) return;
    setOrderLoading(true);
    const timer = setTimeout(() => setOrderLoading(false), 1200);
    return () => clearTimeout(timer);
  }, [selectedOrder]);
  const resetPage = () => {
    clearTimeout(pagingTimer.current);
    setPaging({
      page: 0,
      perPage: 25,
      pageLoading: false,
      pageError: "",
      requestedPage: null,
      requestedPerPage: null,
    });
    setSelectedOrder(null);
  };
  const changePage = (page, perPage) => {
    clearTimeout(pagingTimer.current);
    setSelectedOrder(null);
    setPaging((current) => ({
      ...current,
      pageLoading: true,
      pageError: "",
      requestedPage: page,
      requestedPerPage: perPage,
    }));
    pagingTimer.current = setTimeout(
      () =>
        setPaging((current) =>
          pageFailure
            ? { ...current, pageLoading: false, pageError: "Не удалось загрузить детализацию." }
            : {
                page,
                perPage,
                pageLoading: false,
                pageError: "",
                requestedPage: null,
                requestedPerPage: null,
              },
        ),
      1000,
    );
  };
  const requested = { ...applied, nomination: "manager_speed", date_end: "2026-09-07" };
  const actual = { date_start: "2026-09-01", date_end: "2026-09-02" };
  const summary = {
    ...employee,
    employee_name: "Тестовый менеджер",
    role: "Менеджер",
    data_status: "partial",
    reason: "Заказов без замера: 12.",
    metrics: {
      responsible_days: 2,
      measured_orders: 60,
      orders_over_40: 15,
      handoff_avg_seconds: 2280,
      handoff_measured_days: 2,
      handoff_measured_orders: 60,
    },
  };
  const unknown = {
    ...summary,
    employee_id: 502,
    employee_name: "Сменный менеджер",
    role: "Старший менеджер",
    rank: null,
    data_status: "partial",
    eligibility: "pending",
    reason: "Заказов без замера: 380.",
    metrics: {
      responsible_days: 1,
      measured_orders: 0,
      orders_over_40: null,
      handoff_avg_seconds: null,
    },
  };
  const rows = [
    {
      date: "2026-09-01",
      order_id: 1001,
      order_number: "00001",
      created_at: "2026-09-01 10:00:00",
      given_at: "2026-09-01 10:39:59",
      over_40_duration_seconds: 2399,
      over_40: false,
      handoff_seconds: 2399,
    },
    {
      date: "2026-09-01",
      order_id: 1002,
      order_number: "00002",
      created_at: "2026-09-01 11:00:00",
      given_at: "2026-09-01 11:40:01",
      over_40_duration_seconds: 2401,
      over_40: true,
      handoff_seconds: 2401,
    },
    {
      date: "2026-09-02",
      order_id: 1003,
      order_number: "00003",
      created_at: "2026-09-02 10:00:00",
      given_at: "2026-09-02 10:30:00",
      over_40_duration_seconds: 1800,
      over_40: false,
      handoff_seconds: 1800,
    },
    {
      date: "2026-09-02",
      order_id: 1004,
      order_number: "00004",
      created_at: "2026-09-02 09:00:00",
      given_at: "2026-09-02 11:00:00",
      preorder_at: "2026-09-02 11:00:00",
      first_item_started_at: "2026-09-02 10:18:00",
      table_started_at: "2026-09-02 10:30:00",
      measurement_started_at: "2026-09-02 10:18:00",
      preorder_delta_seconds: 0,
      over_40_duration_seconds: 2520,
      over_40: false,
      handoff_seconds: 2520,
      preorder: true,
    },
  ].map((row) => ({
    assignment_source: "main_user_day",
    responsible_id: summary.employee_id,
    preorder: false,
    ...row,
    long_candidate: true,
    created_timestamp_raw: Date.parse(`${row.created_at.replace(" ", "T")}+04:00`) / 1000,
    given_timestamp_raw: Date.parse(`${row.given_at.replace(" ", "T")}+04:00`) / 1000,
  }));
  const measuredRows = Array.from({ length: 60 }, (_, index) => ({
    ...rows[index % rows.length],
    order_id: 1001 + index,
    order_number: String(index + 1).padStart(5, "0"),
  }));
  const missingRows = Array.from({ length: 12 }, (_, index) => ({
    ...rows[index % 2],
    order_id: 1101 + index,
    order_number: String(index + 101).padStart(5, "0"),
    over_40: null,
    over_40_duration_seconds: null,
    handoff_seconds: null,
    given_at: null,
    given_timestamp_raw: null,
  }));
  const days = [
    { date: "2026-09-01", orders_over_40: 15, measured_orders: 30, handoff_avg_seconds: 2400 },
    { date: "2026-09-02", orders_over_40: 0, measured_orders: 30, handoff_avg_seconds: 2160 },
  ];
  const contest = fixture({
    applied: requested,
    draft: { nomination: "manager_speed", employee_id: null },
    ...sort,
    changeSort: (sortBy, sortDir) => setSort({ sortBy, sortDir }),
    openDetails: (row) => {
      resetPage();
      setSelected(row);
      setDate(null);
    },
    closeDetails: () => {
      resetPage();
      setSelected(null);
    },
    changeDetailDate: (value) => {
      resetPage();
      setDate(value);
    },
    changeDetailPage: changePage,
    retryDetails: () => changePage(paging.requestedPage, paging.requestedPerPage),
  });
  const warning = {
    point_id: 1,
    code: "manager_orders_without_measurement",
    message: "Заказов без замера: 392. Для мест учитываются только заказы с корректным временем.",
  };
  const meta = {
    ...contest.data.meta,
    nomination: "manager_speed",
    requested_period: requested,
    calculated_period: actual,
    manager_average: "daily_mean",
    is_preliminary: true,
    warnings: [warning],
    points: [
      {
        ...point,
        calculated_period: actual,
        available_period: actual,
        participants_count: 2,
        ranked_count: 1,
        is_preliminary: true,
        data_status: "partial",
        warnings: [warning],
      },
    ],
  };
  contest.data = {
    ...contest.data,
    rows: sortContestRows([summary, unknown], sort.sortBy, sort.sortDir),
    meta,
  };
  contest.participants.options = buildContestParticipants([summary, unknown]);
  const matches = (row) => !date || row.date === date;
  const known = selected?.employee_id === summary.employee_id;
  const personalRows = known
    ? [
        ...measuredRows,
        ...missingRows,
        { ...missingRows[0], order_id: 1199, order_number: "00199", long_candidate: false },
      ]
    : Array.from({ length: 380 }, (_, index) => ({
        date: "2026-09-02",
        order_id: 2001 + index,
        order_number: String(index + 1001).padStart(5, "0"),
        created_at: "2026-09-02 12:00:00",
        given_at: null,
        created_timestamp_raw: Date.parse("2026-09-02T12:00:00+04:00") / 1000,
        given_timestamp_raw: null,
        over_40_duration_seconds: null,
        over_40: null,
        handoff_seconds: null,
        assignment_source: "main_user_day",
        preorder: false,
        long_candidate: true,
      }));
  const filteredRows = personalRows.filter(matches);
  const visibleRows = filteredRows.slice(
    paging.page * paging.perPage,
    (paging.page + 1) * paging.perPage,
  );
  contest.detail = {
    ...contest.detail,
    ...paging,
    open: Boolean(selected),
    employee: selected,
    date,
    data: selected
      ? {
          summary: selected,
          rows: visibleRows,
          days: (known
            ? days
            : [
                {
                  date: "2026-09-02",
                  orders_over_40: null,
                  measured_orders: 0,
                  handoff_avg_seconds: null,
                },
              ]
          ).filter(matches),
          shifts: (known ? ["2026-09-01", "2026-09-02"] : ["2026-09-02"])
            .filter((day) => !date || day === date)
            .map((day, index) => ({
              day_id: index + 1,
              date: day,
              min: 480,
              recorded_intervals: [{ time_start: "09:00:00", time_end: "17:00:00" }],
              role_history: [],
            })),
          events: [],
          unclassified_events: [],
          pagination: {
            page: paging.page + 1,
            per_page: paging.perPage,
            total: filteredRows.length,
          },
          meta,
        }
      : null,
  };
  const order = {
    order: {
      order_id: selectedOrder?.order_id,
      type_order: "Самовывоз",
      type_order_: 0,
      sum_order: 200,
    },
    order_items: [{ id: 1, name: "Тестовая позиция", count: 2, price: 100 }],
  };
  return (
    <>
      <Canvas
        contest={contest}
        onOrderOpen={(value) => {
          setOrderLoading(true);
          setSelectedOrder(value);
        }}
      />
      <OrderDetailsModal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        order={selectedOrder ? order : null}
        orderNumber={selectedOrder?.managerOrder?.order_number}
        collapseOrderItems
        hideDeliveryDetails
        hideCustomerDetails
        showOrderType
        hideIntercom
        loading={orderLoading}
        errorContent={<ManagerOrderEvidence order={selectedOrder?.managerOrder} />}
      />
    </>
  );
};
Manager.args = { pageFailure: false };
export const Courier = () => {
  const [selected, setSelected] = useState(null);
  const [date, setDate] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [sort, setSort] = useState({ sortBy: "rank", sortDir: "asc" });
  const [paging, setPaging] = useState({ page: 0, perPage: 50 });
  const rows = [
    {
      ...employee,
      employee_name: "Тестовый курьер",
      role: "Курьер",
      role_ids: [8],
      eligibility: "pending",
      data_status: "pending",
      reason: "Данные кафе неполны; подробности приведены в предупреждениях.",
      metrics: {
        delivered_orders: 64,
        confirmed_errors: 0,
        confirmed_remarks: null,
        waiting_remarks: null,
        worked_days: 2,
      },
    },
    {
      ...employee,
      employee_id: 502,
      employee_name: "Курьер с подтверждённой ошибкой",
      role: "Курьер",
      role_ids: [8],
      rank: null,
      eligibility: "ineligible",
      reason: "Есть подтверждённая ошибка или замечание об ожидании.",
      metrics: {
        delivered_orders: 5,
        confirmed_errors: 1,
        confirmed_remarks: null,
        waiting_remarks: null,
        worked_days: 2,
      },
    },
    {
      ...employee,
      employee_id: 503,
      employee_name: "Курьер с неполными данными",
      role: "Курьер",
      role_ids: [8],
      rank: 2,
      eligibility: "pending",
      data_status: "pending",
      reason: "Данные кафе неполны; подробности приведены в предупреждениях.",
      metrics: {
        delivered_orders: 2,
        confirmed_errors: null,
        confirmed_remarks: null,
        waiting_remarks: null,
        worked_days: 2,
      },
    },
  ];
  const warnings = [
    {
      point_id: 1,
      code: "error_coverage_unconfirmed",
      date: null,
      message: "Полнота персонального учёта ошибок не подтверждена.",
    },
    {
      point_id: 1,
      code: "remark_coverage_unconfirmed",
      date: null,
      message: "Состав и полнота учёта замечаний не подтверждены.",
    },
  ];
  const contest = fixture({
    applied: { ...applied, nomination: "courier" },
    draft: { nomination: "courier", employee_id: null },
    ...sort,
    changeSort: (sortBy, sortDir) => setSort({ sortBy, sortDir }),
    openDetails: (row) => {
      setSelected(row);
      setDate(null);
      setPaging({ page: 0, perPage: 50 });
      setSelectedOrder(null);
    },
    closeDetails: () => {
      setSelected(null);
      setPaging({ page: 0, perPage: 50 });
      setSelectedOrder(null);
    },
    changeDetailDate: (value) => {
      setDate(value);
      setPaging((current) => ({ ...current, page: 0 }));
      setSelectedOrder(null);
    },
    changeDetailPage: (page, perPage) => {
      setPaging((current) => ({ page: perPage === current.perPage ? page : 0, perPage }));
      setSelectedOrder(null);
    },
  });
  const meta = {
    ...contest.data.meta,
    nomination: "courier",
    all_participants: true,
    is_preliminary: true,
    data_checked_through: applied.date_end,
    warnings,
    points: [
      {
        ...point,
        participants_count: 3,
        ranked_count: 2,
        is_preliminary: true,
        data_status: "partial",
        warnings,
      },
    ],
  };
  contest.data = {
    rows: sortContestRows(rows, sort.sortBy, sort.sortDir),
    pagination: { page: 1, per_page: 3, total: 3 },
    meta,
  };
  contest.participants.options = buildContestParticipants(rows);
  const personalOrders = selected
    ? Array.from({ length: selected.metrics.delivered_orders }, (_, index) => ({
        order_id: (selected.employee_id - 500) * 1000 + index + 1,
        order_number: String(index + 1).padStart(5, "0"),
        date:
          selected.employee_id === 501
            ? index < 60
              ? "2026-09-01"
              : "2026-09-02"
            : index % 2
              ? "2026-09-02"
              : "2026-09-01",
        kind: "delivery",
        given_time_present: index !== 1,
      }))
    : [];
  const events =
    selected?.employee_id === 502
      ? [
          {
            source: "err_order_price_users",
            event_id: "assignment:12",
            kind: "error",
            quantity: 1,
            waiting: true,
            name: "Долгое ожидание курьера",
            order_id: 2002,
            order_number: "00002",
            event_date: "2026-09-02",
            confirmed_at: "2026-09-02 18:00:00",
            assignment_ids: [12],
          },
        ]
      : [];
  const unclassified =
    selected?.employee_id === 503
      ? [
          {
            source: "fines_err",
            event_id: 13,
            kind: "remark",
            quantity: 1,
            name: "Замечание",
            order_id: null,
            event_date: "2026-09-02",
            confirmed_at: null,
          },
        ]
      : [];
  const matches = (item) => !date || (item.event_date ?? item.date) === date;
  const days = ["2026-09-01", "2026-09-02"].map((day) => ({
    date: day,
    delivered_orders: personalOrders.filter((row) => row.date === day).length,
  }));
  const filteredRows = personalOrders.filter(matches);
  const visibleRows = filteredRows.slice(
    paging.page * paging.perPage,
    (paging.page + 1) * paging.perPage,
  );
  contest.detail = {
    ...contest.detail,
    ...paging,
    open: Boolean(selected),
    employee: selected,
    date,
    periodDays: selected ? days : [],
    data: selected
      ? {
          summary: selected,
          rows: visibleRows,
          days: days.filter(matches),
          shifts: days
            .filter(matches)
            .map((day, index) => ({
              day_id: index + 1,
              date: day.date,
              app_id: 8,
              min: 480,
              recorded_intervals: [{ time_start: "10:00:00", time_end: "18:00:00" }],
              role_history: [
                {
                  id: index + 1,
                  new_app: 0,
                  role_name: "Курьер",
                  date_time_update: `${day.date} 10:00:00`,
                },
              ],
            })),
          events: events.filter(matches),
          unclassified_events: unclassified.filter(matches),
          pagination: {
            page: paging.page + 1,
            per_page: paging.perPage,
            total: filteredRows.length,
          },
          meta: { ...meta, all_orders: true },
        }
      : null,
  };
  const delivery = personalOrders.find((row) => row.order_id === selectedOrder?.order_id);
  const orderEvidence = selectedOrder?.courierEvidence || delivery;
  const orderNumber = orderEvidence?.order_number;
  return (
    <>
      <Canvas
        contest={contest}
        onOrderOpen={setSelectedOrder}
      />
      <OrderDetailsModal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        orderNumber={orderNumber}
        collapseOrderItems
        hideIntercom
        contextContent={<CourierOrderEvidence order={orderEvidence} />}
        order={
          selectedOrder
            ? {
                order: {
                  order_id: selectedOrder.order_id,
                  type_order: "Доставка",
                  type_order_: 1,
                  type_order_addr_new: employee.point_name,
                  time_order_name: "Оформлен",
                  time_order: delivery
                    ? `${delivery.date.split("-").reverse().join(".")} 12:00`
                    : null,
                  sum_order: 200,
                  fake_dom: 0,
                },
                order_items: [{ id: 1, name: "Тестовая позиция", count: 2, price: 100 }],
              }
            : null
        }
      />
    </>
  );
};
export const Details = () => {
  const contest = fixture();
  const day = (date, count, seconds) => {
    const hours = Array.from({ length: count }, (_, index) => ({
      date,
      work_date: date,
      employee_id: employee.employee_id,
      work_hour: 10 + index,
      stage1_sec: seconds,
      stage2_sec: 0,
      pizza3_sec: 0,
      mentor1_sec: 0,
      mentor2_sec: 0,
      mentor_pizza3_sec: 0,
      worked_sec: 3600,
      load_status: "complete",
      hours_status: "complete",
    }));
    return {
      date,
      cook_seconds: seconds * count,
      worked_seconds: count * 3600,
      workload_min_per_hour: seconds / 60,
      load_status: "complete",
      hours_status: "complete",
      hours,
    };
  };
  const days = [day("2026-09-01", 8, 1800), day("2026-09-02", 4, 900)];
  Object.assign(days[0].hours[0], { stage1_sec: 90, stage2_sec: 30, mentor1_sec: 1680 });
  const rows = days.flatMap((item) => item.hours);
  contest.detail = {
    ...contest.detail,
    open: true,
    employee,
    data: {
      summary: employee,
      days,
      rows,
      shifts: [
        {
          day_id: 1,
          date: "2026-09-01",
          min: 480,
          recorded_intervals: [{ time_start: "10:00:00", time_end: "18:00:00" }],
          role_history: [
            { id: 1, new_app: 0, role_name: "Повар", date_time_update: "2026-09-01 10:00:00" },
          ],
        },
        {
          day_id: 2,
          date: "2026-09-02",
          min: 240,
          recorded_intervals: [{ time_start: "10:00:00", time_end: "14:00:00" }],
          role_history: [
            { id: 2, new_app: "0", role_name: "Повар", date_time_update: "2026-09-02 10:00:00" },
          ],
        },
      ],
      events: [],
      unclassified_events: [],
      pagination: { page: 1, per_page: 50, total: rows.length },
      meta: contest.data.meta,
    },
  };
  return <Canvas contest={contest} />;
};
export const LongPeriodDetails = () => {
  const [selectedDate, setSelectedDate] = useState(null);
  const period = { ...applied, date_start: "2026-10-01", date_end: "2026-11-30" };
  const days = Array.from({ length: 61 }, (_, index) => {
    const date = new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10);
    const hour = {
      date,
      work_date: date,
      employee_id: employee.employee_id,
      work_hour: 10,
      stage1_sec: 90,
      stage2_sec: 0,
      pizza3_sec: 0,
      mentor1_sec: 0,
      mentor2_sec: 0,
      mentor_pizza3_sec: 0,
      worked_sec: 3600,
      load_status: "complete",
      hours_status: "complete",
    };
    return {
      date,
      cook_seconds: 90,
      worked_seconds: 3600,
      workload_min_per_hour: 1.5,
      load_status: "complete",
      hours_status: "complete",
      hours: [hour],
    };
  });
  const summary = {
    ...employee,
    metrics: {
      ...employee.metrics,
      cook_seconds: 5490,
      worked_seconds: 219600,
      workload_min_per_hour: 1.5,
      worked_days: 61,
    },
  };
  const contest = fixture({ applied: period, changeDetailDate: setSelectedDate });
  const meta = {
    ...contest.data.meta,
    requested_period: period,
    calculated_period: period,
    calculated_at: "2026-12-01T10:00:00+04:00",
    data_checked_through: "2026-11-30",
    points: [{ ...point, available_period: period }],
  };
  contest.data = { ...contest.data, rows: [summary], meta };
  const visibleDays = selectedDate ? days.filter((day) => day.date === selectedDate) : days;
  contest.detail = {
    ...contest.detail,
    open: true,
    employee: summary,
    date: selectedDate,
    data: {
      summary,
      days: visibleDays,
      rows: visibleDays.flatMap((day) => day.hours),
      shifts: [],
      events: [],
      unclassified_events: [],
      pagination: { page: 1, per_page: 50, total: visibleDays.length },
      meta,
    },
  };
  return <Canvas contest={contest} />;
};
export const DetailLoading = () => (
  <Canvas
    contest={fixture({
      detail: {
        open: true,
        employee,
        data: null,
        loading: true,
        error: "",
        page: 0,
        perPage: 50,
        date: null,
      },
    })}
  />
);
export const DetailFailed = () => (
  <Canvas
    contest={fixture({
      detail: {
        open: true,
        employee,
        data: null,
        loading: false,
        error: "Не удалось прочитать детализацию.",
        page: 0,
        perPage: 50,
        date: null,
      },
    })}
  />
);

export const MatchingEmployeeNames = () => (
  <Canvas
    contest={fixture({
      participants: {
        options: buildContestParticipants([
          employee,
          { ...employee, employee_id: 502, point_name: "Тольятти, Цветной 1" },
          { ...employee, employee_id: 503, employee_name: "Петров Пётр" },
        ]),
        loading: false,
        loaded: true,
        error: "",
      },
    })}
  />
);
export const EmployeeListLoading = () => (
  <Canvas contest={fixture({ participants: { options: [], loading: true, error: "" } })} />
);
export const EmployeeListFailed = () => (
  <Canvas
    contest={fixture({
      participants: { options: [], loading: false, error: "Не удалось загрузить сотрудников." },
    })}
  />
);

function FilterCanvas({ empty = false }) {
  const points = [
    { id: 1, name: "Тольятти, Ленинградская 47" },
    { id: 2, name: "Тольятти, Ворошилова 12а" },
    { id: 3, name: "Тольятти, Матросова 32" },
    { id: 6, name: "Тольятти, Цветной 1" },
  ];
  const [filters, setFilters] = useState({
    ...applied,
    point_list: empty ? [] : points,
    period_type: "day",
  });
  return (
    <Box sx={{ maxWidth: 1400 }}>
      <PageFilters
        filters={filters}
        points={points}
        contestConfig={{ point_ids: points.map((point) => point.id) }}
        periodPresets={["day", "week", "month"].map((period_type) => ({ period_type }))}
        onFilterChange={(key, value) =>
          setFilters((state) => ({
            ...state,
            [key]: value,
            ...(key === "period_type" ? buildContestRelativePeriod(value) : {}),
          }))
        }
        onApply={noop}
      />
    </Box>
  );
}
export const CommonFilters = () => <FilterCanvas />;
export const CommonFiltersWithoutCafe = () => <FilterCanvas empty />;
