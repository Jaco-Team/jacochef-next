"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";

import { JacoSegmentedTabs, uiColors, uiRadii } from "@/design-system/shared/ui";

import CrmDashboardBlock from "./CrmDashboardBlock";
import CrmDashboardFilters from "./CrmDashboardFilters";
import CrmDashboardHeatmap from "./CrmDashboardHeatmap";
import CrmDashboardLineChart, { ChartLegend, CURRENT_COLOR, PREVIOUS_COLOR } from "./CrmDashboardLineChart";
import CrmDashboardTable from "./CrmDashboardTable";
import {
  dateLabel,
  formatInt,
  formatPercent,
  formatTenth,
  monthLabel,
  periodLabel,
  pluralRu,
} from "./crmDashboardFormat";
import { requestDashboard } from "./crmDashboardQuery";

const EMPTY_PART = { data: null, loading: false, error: "" };

const ACCOUNTS = { key: "accounts", label: "Аккаунты", type: "int" };
const SHARE = { key: "share", label: "Доля, %", type: "tenth" };
const BAR = { key: "bar", type: "bar" };
const MOM = { key: "mom", label: "м/м, %", type: "change", title: "К прошлому месяцу" };
const YOY = { key: "yoy", label: "г/г, %", type: "change", title: "К прошлому году" };
const text = (key, label) => ({ key, label, type: "text" });

const CITY_COLUMNS = [text("name", "Город / кафе"), ACCOUNTS, SHARE, MOM, YOY];
const STRUCTURE_COLUMNS = [text("title", "Дней"), ACCOUNTS, SHARE, MOM, YOY];
const BALANCE_COLUMNS = [
  text("title", "Показатель"),
  { key: "value", label: "Аккаунты", type: "int" },
  MOM,
  YOY,
];
const ORDERS_COLUMNS = [text("title", "Заказы"), ACCOUNTS, BAR, SHARE, MOM, YOY];
const ORDER_SEGMENT_COLUMNS = [text("title", "Сегмент"), text("condition", "Условие"), ACCOUNTS, BAR, SHARE];
const AGE_COLUMNS = [
  text("title", "Срок"),
  ACCOUNTS,
  { key: "buyers", label: "Активные", type: "int", title: "Купили за выбранный период" },
  { ...SHARE, title: "Активные от аккаунтов этого возраста" },
  { key: "revenue", label: "Выручка, руб.", type: "int" },
];
const FREQUENCY_COLUMNS = [
  text("title", "Средний интервал"),
  ACCOUNTS,
  BAR,
  SHARE,
  { key: "avg_check", label: "Ср. чек, руб.", type: "int" },
];
const LTV_COLUMNS = [text("title", "За период"), { key: "value", label: "Руб.", type: "int" }, MOM, YOY];
const CONCENTRATION_COLUMNS = [
  text("title", "Группа"),
  ACCOUNTS,
  { key: "revenue", label: "Выручка, руб.", type: "int" },
  { ...SHARE, label: "Доля выручки, %" },
];
const PREFERENCE_COLUMNS = [
  text("title", "Категории"),
  ACCOUNTS,
  SHARE,
  { key: "avg_check", label: "Чек, руб.", type: "int" },
  { key: "orders_per_account", label: "Заказов на акк.", type: "tenth" },
];
const CHANNEL_COLUMNS = [text("title", "Канал"), ACCOUNTS, BAR, SHARE, MOM];
const RFM_COLUMNS = [
  text("title", "Сегмент"),
  ACCOUNTS,
  SHARE,
  { key: "revenue_share", label: "Выручка, %", type: "tenth", title: "Доля в выручке выбранного периода" },
  MOM,
];

/** Строки блока «Вклад покупателей»: в ответе группы, в таблице они стоят столбцами. */
const CONTRIBUTION_ROWS = [
  ["accounts", "Аккаунты", formatInt],
  ["accounts_share", "Доля покупателей, %", formatTenth],
  ["orders", "Заказы", formatInt],
  ["orders_per_account", "Заказов на аккаунт", formatTenth],
  ["avg_check", "Средний чек, руб.", formatInt],
  ["revenue", "Выручка, руб.", formatInt],
  ["revenue_share", "Доля выручки, %", formatTenth],
  ["discount", "Средняя скидка, %", formatTenth],
];

const ORDER_TABS = [
  { id: "by_orders", label: "По заказам" },
  { id: "by_segments", label: "По сегментам" },
];
const CONCENTRATION_TABS = [
  { id: "chart", label: "График" },
  { id: "table", label: "Таблица" },
];
const RFM_TABS = [
  { id: "accounts", label: "Аккаунты" },
  { id: "revenue_per_account", label: "Руб. на аккаунт" },
];

const ACCOUNT_SERIES = [
  { field: "accounts", color: CURRENT_COLOR },
  { field: "previous_accounts", color: PREVIOUS_COLOR, dashed: true, labelBelow: true },
];
const CONCENTRATION_SERIES = [{ field: "share", color: CURRENT_COLOR }];
const PERCENT_AXIS = { min: 0, max: 100 };

function Tabs({ items, value, onChange, width = 240, label }) {
  return (
    <JacoSegmentedTabs
      size="compact"
      items={items}
      value={value}
      onChange={(_, next) => onChange(next)}
      aria-label={label}
      sx={{ width: { xs: "100%", sm: width }, boxSizing: "border-box" }}
      tabSx={{ whiteSpace: "nowrap" }}
    />
  );
}

function Note({ children, strong = false }) {
  return (
    <Typography
      component="div"
      sx={{
        mt: 1.5,
        fontSize: strong ? 13 : 12,
        lineHeight: 1.45,
        fontWeight: strong ? 600 : 400,
        color: strong ? uiColors.textStrong : uiColors.text,
      }}
    >
      {children}
    </Typography>
  );
}

function Card({ title, value, caption, highlighted }) {
  return (
    <Box
      sx={{
        height: "100%",
        boxSizing: "border-box",
        p: 2,
        borderRadius: uiRadii.lg,
        border: `1px solid ${highlighted ? uiColors.primary : uiColors.border}`,
        backgroundColor: highlighted ? uiColors.primarySoft : uiColors.surface,
      }}
    >
      <Typography
        component="div"
        sx={{ fontSize: 14, fontWeight: 600, color: uiColors.textStrong }}
      >
        {title}
      </Typography>
      <Typography
        component="div"
        sx={{ mt: 0.5, fontSize: { xs: 26, sm: 28 }, lineHeight: 1.2, fontWeight: 700, color: uiColors.primary }}
      >
        {value}
      </Typography>
      <Typography
        component="div"
        sx={{ mt: 0.5, fontSize: 13, color: uiColors.text }}
      >
        {caption}
      </Typography>
    </Box>
  );
}

function Cards({ cards, period }) {
  const span = period.single_month ? "за месяц" : "за период";
  const { accounts, active, buyers, net_growth: net } = cards;

  return (
    <Grid
      container
      spacing={2}
      role="group"
      aria-label="Ключевые показатели"
    >
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <Card
          highlighted
          title="Всего аккаунтов"
          value={formatInt(accounts.value)}
          caption={`м/м ${formatPercent(accounts.mom)} · г/г ${formatPercent(accounts.yoy)}`}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <Card
          title="Действующие за 90 дней"
          value={formatInt(active.value)}
          caption={`${formatPercent(active.share)} от всей базы`}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <Card
          title={`Покупатели ${span}`}
          value={formatInt(buyers.value)}
          caption={`${formatPercent(buyers.share)} ${buyers.share_of === "active" ? "действующих" : "от всей базы"}`}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <Card
          title="Чистый прирост"
          value={formatInt(net.value)}
          caption={`${formatPercent(net.percent)} к действующим на начало`}
        />
      </Grid>
    </Grid>
  );
}

function AccountsChart({ points }) {
  const years = points.map((point) => point.date.slice(0, 4));
  const sameYear = years.every((year) => year === years[0]);
  const data = useMemo(
    () =>
      points.map((point) => ({
        label: monthLabel(point.date),
        accounts: point.accounts,
        accountsText: formatInt(point.accounts),
        previous_accounts: point.previous_accounts,
        previous_accountsText: formatInt(point.previous_accounts),
        tooltip: `${dateLabel(point.date)}: [bold]${formatInt(point.accounts)}[/]\n${dateLabel(point.previous_date)}: [bold]${formatInt(point.previous_accounts)}[/]`,
      })),
    [points],
  );

  return (
    <>
      <ChartLegend
        items={[
          { label: sameYear ? years[0] : "Последние 6 месяцев", color: CURRENT_COLOR },
          { label: sameYear ? String(years[0] - 1) : "Год назад", color: PREVIOUS_COLOR, dashed: true },
        ]}
      />
      <CrmDashboardLineChart
        data={data}
        series={ACCOUNT_SERIES}
        height={280}
        label="Число аккаунтов на конец каждого из шести месяцев и год назад"
      />
    </>
  );
}

/** Пока ответа и ошибки ещё нет, блок показывает заглушку, а не «Нет данных». */
function blockState({ data, loading, error }) {
  return { loading: loading || (!data && !error), error, hasData: Boolean(data) };
}

function cityRows(cities, openedId) {
  return cities.flatMap((city) => [
    { ...city, key: `city-${city.id}`, highlighted: true },
    ...(city.id === openedId ? city.cafes.map((cafe) => ({ ...cafe, key: `cafe-${cafe.id}` })) : []),
  ]);
}

function contributionTable(groups) {
  return {
    columns: [text("title", "Показатель"), ...groups.map((group) => ({ key: group.key, label: group.title }))],
    rows: CONTRIBUTION_ROWS.map(([field, title, format]) => ({
      key: field,
      title,
      highlighted: field === "revenue",
      ...Object.fromEntries(groups.map((group) => [group.key, format(group[field])])),
    })),
  };
}

function balanceFormula(rows) {
  const value = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return [
    `${formatInt(value.new)} новых + ${formatInt(value.reactivated)} вернувшихся − ${formatInt(value.lost)} ушедших`,
    `${formatInt(value.net)} ${pluralRu(value.net, ["аккаунт", "аккаунта", "аккаунтов"])}`,
  ].join(" = ");
}

function OverviewBlocks({ part, cityId, onCityChange, ordersTab, onOrdersTabChange, lastBlockRef }) {
  const { data } = part;
  const cities = data?.cities ?? [];
  const opened = cities.some((city) => city.id === cityId) ? cityId : cities[0]?.id;
  const contribution = data ? contributionTable(data.contribution) : null;
  const block = blockState(part);

  return (
    <>
      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Аккаунты"
          subtitle="На конец каждого месяца · сравнение с прошлым годом"
        >
          {data ? <AccountsChart points={data.chart} /> : null}
        </CrmDashboardBlock>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Города и кафе"
          subtitle="По первому заказу · доля от населения города или района кафе"
          actions={
            cities.length > 1 ? (
              <Tabs
                label="Город"
                items={cities.map((city) => ({ id: city.id, label: city.name }))}
                value={opened}
                onChange={onCityChange}
              />
            ) : null
          }
        >
          <CrmDashboardTable
            label="Аккаунты по городам и кафе"
            columns={CITY_COLUMNS}
            rows={cityRows(cities, opened)}
          />
        </CrmDashboardBlock>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Структура клиентской базы"
          subtitle="Дней с последнего выполненного заказа · доля от всей базы"
        >
          <CrmDashboardTable
            label="Структура клиентской базы"
            columns={STRUCTURE_COLUMNS}
            rows={data?.structure ?? []}
          />
        </CrmDashboardBlock>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Баланс действующих аккаунтов"
          subtitle="Действующий аккаунт имеет хотя бы один заказ за последние 90 дней"
        >
          {data ? (
            <>
              <CrmDashboardTable
                label="Баланс действующих аккаунтов"
                columns={BALANCE_COLUMNS}
                rows={data.balance.map((row) => ({ ...row, highlighted: row.key === "net" }))}
              />
              <Note strong>{balanceFormula(data.balance)}</Note>
              <Note>
                Ушедший — 90-й день без заказа, реактивированный — заказ после перерыва больше 90 дней. Если клиент
                ушёл и вернулся несколько раз, учитывается каждый переход.
              </Note>
            </>
          ) : null}
        </CrmDashboardBlock>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Заказы за всё время"
          subtitle="Количество выполненных заказов с первой покупки"
          actions={
            <Tabs
              label="Группировка заказов"
              items={ORDER_TABS}
              value={ordersTab}
              onChange={onOrdersTabChange}
              width={260}
            />
          }
        >
          <CrmDashboardTable
            label="Аккаунты по числу заказов"
            columns={ordersTab === "by_orders" ? ORDERS_COLUMNS : ORDER_SEGMENT_COLUMNS}
            rows={data?.orders[ordersTab] ?? []}
          />
        </CrmDashboardBlock>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Вклад покупателей в продажи"
          subtitle={`${data?.period.single_month ? "За месяц" : "За период"} · каждый покупатель входит только в одну группу`}
        >
          {contribution ? (
            <CrmDashboardTable
              label="Вклад новых, повторных и реактивированных покупателей"
              {...contribution}
            />
          ) : null}
        </CrmDashboardBlock>
      </Grid>

      <Grid
        ref={lastBlockRef}
        size={{ xs: 12, lg: 6 }}
      >
        <CrmDashboardBlock
          {...block}
          title="Возраст клиентской базы"
          subtitle={`С первого заказа · активные покупали ${data?.period.single_month ? "в отчётном месяце" : "в выбранном периоде"}`}
        >
          <CrmDashboardTable
            label="Возраст клиентской базы"
            columns={AGE_COLUMNS}
            rows={data?.ages ?? []}
          />
        </CrmDashboardBlock>
      </Grid>
    </>
  );
}

function ConcentrationChart({ rows }) {
  const top10 = rows.find((row) => row.percent === 10);
  const data = useMemo(
    () =>
      rows.map((row) => ({
        label: `${row.percent}%`,
        share: row.share,
        shareText: formatPercent(row.share),
        tooltip: `Топ ${row.percent}%: [bold]${formatInt(row.accounts)}[/] ${pluralRu(row.accounts, ["аккаунт", "аккаунта", "аккаунтов"])}\nВыручка: [bold]${formatInt(row.revenue)} ₽[/] · ${formatPercent(row.share)}`,
      })),
    [rows],
  );

  return (
    <>
      <Typography
        component="div"
        sx={{ fontSize: 13, fontWeight: 600, color: uiColors.primary, textAlign: { sm: "right" } }}
      >
        Топ 10% аккаунтов дают {formatPercent(top10?.share)} выручки
      </Typography>
      <CrmDashboardLineChart
        data={data}
        series={CONCENTRATION_SERIES}
        axis={PERCENT_AXIS}
        numberFormat="#'%'"
        height={230}
        label="Доля выручки самых крупных клиентов"
      />
    </>
  );
}

function ValueBlocks({ part }) {
  const [concentrationTab, setConcentrationTab] = useState("chart");
  const [rfmMetric, setRfmMetric] = useState("accounts");
  const { data } = part;
  const frequency = data?.frequency;
  const block = blockState(part);
  const span = data?.period.single_month ? "За месяц" : "За период";

  return (
    <>
      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Частота покупок"
          subtitle={
            frequency
              ? `За год · ${formatInt(frequency.accounts)} ${pluralRu(frequency.accounts, ["покупатель", "покупателя", "покупателей"])} с двумя и более заказами`
              : "За год · покупатели с двумя и более заказами"
          }
        >
          {frequency ? (
            <>
              <CrmDashboardTable
                label="Средний интервал между заказами"
                columns={FREQUENCY_COLUMNS}
                rows={frequency.rows}
              />
              <Note strong>
                Средний интервал {formatInt(frequency.average_days)}{" "}
                {pluralRu(frequency.average_days, ["день", "дня", "дней"])} · Медиана {formatInt(frequency.median_days)}{" "}
                {pluralRu(frequency.median_days, ["день", "дня", "дней"])} · Заказов в месяц{" "}
                {formatTenth(frequency.orders_per_month)}
              </Note>
              <Note>Заказов в месяц — на одного покупателя последнего месяца периода.</Note>
            </>
          ) : null}
        </CrmDashboardBlock>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Ценность клиента · LTV"
          subtitle="Выручка на аккаунт · учитываются клиенты с полным сроком наблюдения"
        >
          <CrmDashboardTable
            label="Выручка на аккаунт"
            columns={LTV_COLUMNS}
            rows={data?.ltv ?? []}
          />
        </CrmDashboardBlock>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Концентрация выручки"
          subtitle="Доля выручки за всё время · группы включают предыдущие"
          actions={
            <Tabs
              label="Вид блока «Концентрация выручки»"
              items={CONCENTRATION_TABS}
              value={concentrationTab}
              onChange={setConcentrationTab}
              width={210}
            />
          }
        >
          {data && concentrationTab === "chart" ? <ConcentrationChart rows={data.concentration} /> : null}
          {data && concentrationTab === "table" ? (
            <CrmDashboardTable
              label="Концентрация выручки"
              columns={CONCENTRATION_COLUMNS}
              rows={data.concentration.map((row) => ({ ...row, title: `Топ ${row.percent}%` }))}
            />
          ) : null}
        </CrmDashboardBlock>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Покупательские предпочтения"
          subtitle={`${span} · все категории, которые покупал клиент`}
        >
          <CrmDashboardTable
            label="Покупательские предпочтения"
            columns={PREFERENCE_COLUMNS}
            rows={data?.preferences ?? []}
          />
          <Note>Напитки и соусы не учитываются, «Другое» — клиенты, которые купили только их.</Note>
        </CrmDashboardBlock>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <CrmDashboardBlock
          {...block}
          title="Доступность для коммуникаций"
          subtitle="Охват при наличии согласия · аудитории каналов пересекаются"
        >
          {data?.channels ? (
            <>
              <CrmDashboardTable
                label="Доступность каналов связи"
                columns={CHANNEL_COLUMNS}
                rows={data.channels.map((row) => ({ ...row, highlighted: row.key === "any_channel" }))}
              />
              <Note>
                Согласие на рассылку в базе одно, общее для SMS и email. Подтверждённый телефон сам по себе не даёт
                согласия на рассылку.
              </Note>
            </>
          ) : (
            <Note>На конец этого периода истории согласий ещё нет: она ведётся с 12 апреля 2025 года.</Note>
          )}
        </CrmDashboardBlock>
      </Grid>

      <Grid size={12}>
        <CrmDashboardBlock
          {...block}
          title="RFM-анализ клиентской базы"
          subtitle="Давность последней покупки × число заказов за всё время · цвет показывает величину выбранного показателя"
          actions={
            <Tabs
              label="Показатель тепловой карты"
              items={RFM_TABS}
              value={rfmMetric}
              onChange={setRfmMetric}
              width={280}
            />
          }
        >
          {data ? (
            <Grid
              container
              spacing={3}
            >
              <Grid size={{ xs: 12, lg: 6 }}>
                <CrmDashboardHeatmap
                  columns={data.rfm.columns}
                  rows={data.rfm.rows}
                  metric={rfmMetric}
                />
              </Grid>
              <Grid size={{ xs: 12, lg: 6 }}>
                <CrmDashboardTable
                  label="Сегменты RFM"
                  columns={RFM_COLUMNS}
                  rows={data.rfm.segments.map((row) => ({ ...row, hint: row.rule }))}
                />
                <Note>
                  Выручка, % — доля сегмента в выручке {data.period.single_month ? "месяца" : "периода"}. Дни и заказы
                  считаются на конец периода, заказы — за всё время.
                </Note>
              </Grid>
            </Grid>
          ) : null}
        </CrmDashboardBlock>
      </Grid>
    </>
  );
}

function useDashboardPart(method, query, enabled = true) {
  const [part, setPart] = useState(EMPTY_PART);

  useEffect(() => {
    if (!query || !enabled) return undefined;
    let cancelled = false;
    setPart((previous) => ({ ...previous, loading: true, error: "" }));
    requestDashboard(method, query)
      .then((data) => !cancelled && setPart({ data, loading: false, error: "" }))
      .catch((error) => !cancelled && setPart({ data: null, loading: false, error: error.message }));
    return () => {
      cancelled = true;
    };
  }, [method, query, enabled]);

  return part;
}

/** Дашборд клиентской базы, вкладка «Дашборд». Вторая половина блоков загружается при прокрутке к ней. */
export default function CrmDashboard({ points, showAlert }) {
  const [query, setQuery] = useState(null);
  const [valueVisible, setValueVisible] = useState(false);
  const [cityId, setCityId] = useState(null);
  const [ordersTab, setOrdersTab] = useState("by_orders");
  const valueAnchor = useRef(null);

  const overview = useDashboardPart("get_dashboard", query);
  const value = useDashboardPart("get_dashboard_value", query, valueVisible);

  useEffect(() => {
    if (valueVisible || !valueAnchor.current) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setValueVisible(true);
      },
      { rootMargin: "400px" },
    );
    observer.observe(valueAnchor.current);
    return () => observer.disconnect();
  }, [valueVisible]);

  const info = overview.data;

  return (
    <Box
      component="section"
      className="v2-module"
      aria-label="Дашборд клиентской базы"
      sx={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      <CrmDashboardFilters
        points={points}
        loading={overview.loading || value.loading}
        onSubmit={setQuery}
        showAlert={showAlert}
      />

      {info ? (
        <>
          <Typography
            component="div"
            sx={{ fontSize: 13, color: uiColors.text }}
          >
            Период: {periodLabel(info.period)} · данные на {dateLabel(info.data_through)}
          </Typography>
          <Box sx={{ opacity: overview.loading ? 0.55 : 1, transition: "opacity 0.2s" }}>
            <Cards
              cards={info.cards}
              period={info.period}
            />
          </Box>
        </>
      ) : null}

      <Grid
        container
        spacing={2}
      >
        <OverviewBlocks
          part={overview}
          cityId={cityId}
          onCityChange={setCityId}
          ordersTab={ordersTab}
          onOrdersTabChange={setOrdersTab}
          lastBlockRef={valueAnchor}
        />
        <ValueBlocks part={value} />
      </Grid>

      <Typography
        component="div"
        sx={{ fontSize: 12, lineHeight: 1.5, color: uiColors.text }}
      >
        Аккаунт — клиент сайта с хотя бы одним выполненным заказом по его телефону, регистрация совпадает с первой
        покупкой. Клиент относится к кафе первого заказа. Заказы без телефона (касса и зал) не входят, поэтому выручка
        здесь меньше, чем в «Статистике продаж».
      </Typography>
    </Box>
  );
}
