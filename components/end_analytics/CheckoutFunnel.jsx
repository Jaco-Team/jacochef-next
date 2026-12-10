import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import JacoButton from "@/design-system/shared/ui/JacoButton";
import JacoSelect from "@/design-system/shared/ui/JacoSelect";
import { api_laravel } from "@/src/api_new";

const devices = [
  { id: "all", name: "Все устройства" },
  { id: "desktop", name: "Десктоп" },
  { id: "mobile", name: "Мобильный сайт" },
  { id: "unknown", name: "Устройство не определено" },
];
const number = new Intl.NumberFormat("ru-RU");
const percent = new Intl.NumberFormat("ru-RU", { style: "percent", maximumFractionDigits: 1 });
const sourceKey = (group) => JSON.stringify([group.source, group.medium]);
const utmFilters = ["src_source", "src_medium", "src_campaign", "src_term", "src_content"];

function stageCounts(row) {
  const visits = number.format(row.visits);
  const events = number.format(row.events);
  const visitLabel = row.key === "purchase" ? "Визиты с заказом" : "Визиты";
  return `${visitLabel} ${visits} · ${row.eventLabel} ${events}`;
}

function methodCounts(counts) {
  return `Карта ${number.format(counts.bank_card)} · СБП ${number.format(counts.sbp)}`;
}

function hasMethodCounts(counts) {
  return counts?.bank_card != null && counts?.sbp != null;
}

function OnlinePayments({ payments, groups, allGroups, hasUtm }) {
  if (!payments?.available) {
    return <Typography variant="body2" color="text.secondary">Данные об онлайн-оплатах недоступны.</Typography>;
  }
  const matched = { bank_card: 0, sbp: 0 };
  const complete = groups.every((group) => hasMethodCounts(group.payments));
  if (complete) {
    for (const group of groups) {
      matched.bank_card += Number(group.payments.bank_card);
      matched.sbp += Number(group.payments.sbp);
    }
  }
  const showUnmatched = allGroups && !hasUtm && hasMethodCounts(payments.unmatched);
  const showIncomplete = allGroups && hasMethodCounts(payments.incomplete);
  return (
    <Stack spacing={1.5}>
      <Box sx={{ borderLeft: "3px solid", borderColor: "success.main", pl: 1.5 }}>
        <Typography variant="subtitle2">
          Из них оплачено онлайн · {complete ? number.format(matched.bank_card + matched.sbp) : "Нет данных"}
        </Typography>
        {complete && <Typography variant="body2">{methodCounts(matched)}</Typography>}
      </Box>
      {(showIncomplete || showUnmatched) && (
        <Stack spacing={0.5}>
          <Typography variant="subtitle2">Оплаты вне воронки</Typography>
          {showIncomplete && (
            <Typography variant="body2" color="text.secondary">
              С визитом без полной последовательности этапов · {methodCounts(payments.incomplete)}
            </Typography>
          )}
          {showUnmatched && (
            <Typography variant="body2" color="text.secondary">
              Без однозначной привязки к визиту (по дате списания) · {methodCounts(payments.unmatched)}
            </Typography>
          )}
        </Stack>
      )}
    </Stack>
  );
}

function visitShare(row, base) {
  if (!row.available || !base?.available || base.visits === 0 || row.start !== base.start)
    return null;
  return row.visits / base.visits;
}

const stageColors = {
  visits: 0x285e9c,
  cart: 0x3e77b9,
  fulfillment: 0x568cc1,
  confirmation: 0x70a1cb,
  purchase: 0x168460,
};

function FunnelCanvas({ stages, entry }) {
  const element = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let root;
    setFailed(false);
    const draw = async () => {
      const [am5, am5percent] = await Promise.all([
        import("@amcharts/amcharts5"),
        import("@amcharts/amcharts5/percent"),
      ]);
      if (disposed || !element.current) return;
      root = am5.Root.new(element.current);
      root.container.set("layout", root.verticalLayout);

      // Каждый непрерывный участок имеет одну шкалу ширины относительно входа.
      const runs = [];
      for (const stage of stages) {
        const measured = visitShare(stage, entry) !== null;
        if (runs.at(-1)?.measured !== measured) runs.push({ measured, rows: [] });
        runs.at(-1).rows.push(stage);
      }
      for (const run of runs) {
        const height = am5.percent((100 * run.rows.length) / stages.length);
        const max = Math.max(...run.rows.map((row) => row.visits));
        if (!run.measured || max === 0) {
          root.container.children.push(am5.Container.new(root, { height }));
          continue;
        }
        const chart = root.container.children.push(
          am5percent.SlicedChart.new(root, {
            height,
            width: am5.percent((100 * max) / entry.visits),
            x: am5.p50,
            centerX: am5.p50,
            paddingTop: 0,
            paddingBottom: 0,
            paddingLeft: 0,
            paddingRight: 0,
          }),
        );
        const series = chart.series.push(
          am5percent.FunnelSeries.new(root, {
            orientation: "vertical",
            valueField: "visits",
            categoryField: "label",
            alignLabels: false,
            bottomRatio: 1,
            ignoreZeroValues: false,
          }),
        );
        series.labels.template.set("forceHidden", true);
        series.ticks.template.set("forceHidden", true);
        series.links.template.setAll({ height: 2, fillOpacity: 0 });
        series.slices.template.setAll({
          templateField: "sliceSettings",
          tooltipText: "{category}\n{countsText}",
        });
        series.data.setAll(
          run.rows.map((row) => ({
            label: row.label,
            visits: row.visits,
            countsText: stageCounts(row),
            sliceSettings: { fill: am5.color(stageColors[row.key]) },
          })),
        );
      }
    };
    draw().catch(() => {
      if (!disposed) {
        root?.dispose();
        root = null;
        setFailed(true);
      }
    });
    return () => {
      disposed = true;
      root?.dispose();
    };
  }, [stages, entry]);

  return (
    <Box sx={{ position: "relative", minWidth: 0 }}>
      <Box
        ref={element}
        aria-hidden="true"
        sx={{ position: "absolute", inset: 0 }}
      />
      {failed && (
        <Typography
          variant="caption"
          color="text.secondary"
        >
          График недоступен
        </Typography>
      )}
    </Box>
  );
}

function StageMetrics({ row }) {
  const first = row.key === "visits";
  const comparison = first ? "от всех визитов" : `от этапа «${row.base?.label}»`;
  let note;
  if (row.conversion === null && row.available) {
    if (!row.base?.available) note = "Нет данных предыдущего этапа";
    else if (row.start !== row.base.start) note = "Разные периоды наблюдения";
    else note = first ? "Нет визитов" : "На предыдущем этапе 0 визитов";
  }
  return (
    <Box sx={{ minWidth: 0 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 10px" }}>
        <Typography
          variant="subtitle2"
          sx={{ fontWeight: 600, lineHeight: 1.35 }}
        >
          {row.label}
          {row.optional ? " (при показе)" : ""}
        </Typography>
        {row.conversion !== null && (
          <Typography
            variant="subtitle2"
            title={comparison}
            aria-label={`Конверсия ${percent.format(row.conversion)} ${comparison}`}
            sx={{
              fontWeight: 700,
              whiteSpace: "nowrap",
              color: row.key === "purchase" ? "success.dark" : "text.primary",
            }}
          >
            {percent.format(row.conversion)}
          </Typography>
        )}
      </Box>
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mt: 0.3 }}
      >
        {row.available ? stageCounts(row) : "Нет данных"}
      </Typography>
      {note && (
        <Typography
          variant="caption"
          color="text.secondary"
        >
          {note}
        </Typography>
      )}
    </Box>
  );
}

function FunnelChart({ steps, groups, device, dateStart, purchaseLabel, children }) {
  const rows = steps
    .filter((step) => step.key !== "fulfillment" || device === "desktop")
    .map((step) => {
      let visits = 0;
      let events = 0;
      for (const group of groups) {
        visits += group.counts[step.key]?.visits ?? 0;
        events += group.counts[step.key]?.events ?? 0;
      }
      return {
        ...step,
        visits,
        events,
        eventLabel: step.key === "purchase" ? purchaseLabel : "События",
        start: step.available_from > dateStart ? step.available_from : dateStart,
      };
    });
  const entry = rows.find((row) => row.key === "visits");
  let previous = entry;
  const stages = rows.map((row) => {
    const base = previous;
    if (!row.optional) previous = row;
    return { ...row, base, conversion: visitShare(row, base) };
  });
  const mandatory = stages.filter((row) => !row.optional);
  const purchase = rows.find((row) => row.key === "purchase");
  const orderShare = purchase ? visitShare(purchase, entry) : null;
  const availableRows = rows.filter((row) => row.available);
  const laterStarts = new Map();
  for (const row of availableRows) {
    if (row.start <= dateStart) continue;
    if (!laterStarts.has(row.start)) laterStarts.set(row.start, []);
    laterStarts.get(row.start).push(row.label);
  }

  return (
    <Stack spacing={2}>
      <Box>
        <Typography
          variant="subtitle2"
          color="text.secondary"
        >
          Конверсия из визита в заказ
        </Typography>
        {orderShare !== null ? (
          <Stack
            direction="row"
            sx={{ alignItems: "baseline", flexWrap: "wrap", gap: "2px 12px" }}
          >
            <Typography
              variant="h4"
              sx={{ fontWeight: 700, color: "success.dark" }}
            >
              {percent.format(orderShare)}
            </Typography>
            <Typography variant="body2">
              {number.format(purchase.visits)} из {number.format(entry.visits)} визитов
            </Typography>
          </Stack>
        ) : (
          <Typography variant="body2">
            {entry?.visits === 0 && entry.available ? "Нет визитов" : "Нет сопоставимых данных"}
          </Typography>
        )}
      </Box>
      {[...laterStarts].map(([start, labels]) => (
        <Typography
          key={start}
          variant="body2"
          color="text.secondary"
        >
          Данные с {dayjs(start).format("DD.MM.YYYY")}
          {labels.length === availableRows.length ? "." : ` — ${labels.join(", ")}.`}
        </Typography>
      ))}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 0.65fr) minmax(0, 1.35fr)",
            sm: "minmax(0, 1fr) minmax(0, 1fr)",
          },
          columnGap: { xs: 1.5, sm: 3 },
        }}
      >
        <FunnelCanvas
          stages={mandatory}
          entry={entry}
        />
        <Box
          component="ol"
          sx={{
            display: "grid",
            gridAutoRows: "1fr",
            listStyle: "none",
            m: 0,
            p: 0,
          }}
        >
          {mandatory.map((row) => (
            <Box
              key={row.key}
              component="li"
              sx={{
                display: "grid",
                alignItems: "center",
                minHeight: 64,
                py: 0.5,
                borderBottom: "1px solid",
                borderColor: "divider",
                "&:last-of-type": { border: 0 },
              }}
            >
              <StageMetrics row={row} />
            </Box>
          ))}
        </Box>
      </Box>
      {children}
      {stages
        .filter((row) => row.optional)
        .map((row) => (
          <Box
            key={row.key}
            sx={{ borderLeft: "2px dashed", borderColor: "divider", pl: 1.5 }}
          >
            <Typography
              variant="caption"
              color="text.secondary"
            >
              Необязательный этап после «{row.base?.label}»
            </Typography>
            <StageMetrics row={row} />
          </Box>
        ))}
    </Stack>
  );
}

function Breakdown({ data, dateStart, filters }) {
  const [device, setDevice] = useState("all");
  const [source, setSource] = useState("all");
  const deviceGroups = data.groups.filter((group) => device === "all" || group.device === device);
  const sources = new Map();
  for (const group of data.groups) {
    const key = sourceKey(group);
    if (!sources.has(key)) {
      sources.set(key, { id: key, name: `${group.source} / ${group.medium}`, visits: 0 });
    }
    if (device === "all" || group.device === device) {
      sources.get(key).visits += group.counts.visits?.visits ?? 0;
    }
  }
  const options = [...sources.values()]
    .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name, "ru"))
    .map((item) => ({ id: item.id, name: `${item.name} · ${number.format(item.visits)}` }));
  const selectedGroups = deviceGroups.filter(
    (group) => source === "all" || sourceKey(group) === source,
  );
  const paymentSummary = (
    <OnlinePayments
      payments={data.payments}
      groups={selectedGroups}
      allGroups={device === "all" && source === "all"}
      hasUtm={utmFilters.some((key) => Boolean(filters[key]?.length))}
    />
  );
  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
      >
        <JacoSelect
          label="Источник / канал · визиты"
          value={source}
          onChange={(event) => setSource(event.target.value)}
          options={[{ id: "all", name: "Все источники" }, ...options]}
          allowNone={false}
        />
        <JacoSelect
          label="Устройство"
          value={device}
          onChange={(event) => setDevice(event.target.value)}
          options={devices}
          allowNone={false}
        />
      </Stack>
      {selectedGroups.length > 0 ? (
        <FunnelChart
          steps={data.steps}
          groups={selectedGroups}
          device={device}
          dateStart={dateStart}
          purchaseLabel={data.payments?.available ? "Покупки" : "События покупки"}
        >
          {paymentSummary}
        </FunnelChart>
      ) : (
        <>
          <Typography variant="body2">
            {data.steps.find((step) => step.key === "visits")?.available
              ? "За выбранный период и с этими фильтрами визитов нет."
              : "Нет данных за выбранный период."}
          </Typography>
          {paymentSummary}
        </>
      )}
    </Stack>
  );
}

export default function CheckoutFunnel({ report }) {
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState(null);
  const current = result?.report === report ? result : null;

  useEffect(() => {
    if (!expanded || current) return;
    let active = true;
    const { cities, src_source, src_medium, src_campaign, src_term, src_content } = report.filters;
    const load = async () => {
      try {
        const response = await api_laravel("end_analytics", "get_checkout_funnel", {
          city_id: cities.id,
          dateStart: report.dateStart,
          dateEnd: report.dateEnd,
          src_source,
          src_medium,
          src_campaign,
          src_term,
          src_content,
        });
        const data = response?.data;
        if (!data?.st) throw new Error(data?.text || "Не удалось загрузить воронку");
        if (active) setResult({ report, data });
      } catch (error) {
        if (active) setResult({ report, error: error.message || "Не удалось загрузить воронку" });
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [expanded, report, current]);

  return (
    <Accordion
      expanded={expanded}
      onChange={(_, open) => setExpanded(open)}
      disableGutters
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        id="checkout-funnel-heading"
        aria-controls="checkout-funnel"
      >
        <Typography variant="h6">Воронка сайта от визита до заказа</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ maxWidth: 840, mx: "auto" }}>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mb: 2 }}
        >
          Ширина ступени показывает долю от всех визитов, процент — конверсию от предыдущего
          обязательного этапа.
        </Typography>
        {!current ? (
          <LinearProgress aria-label="Загрузка воронки" />
        ) : current.error || !current.data.available ? (
          <Stack
            direction="row"
            sx={{ gap: 2, alignItems: "center" }}
          >
            <Typography variant="body2">{current.error || "Данные воронки недоступны"}</Typography>
            <JacoButton
              compact
              tone="secondary"
              onClick={() => setResult(null)}
            >
              Повторить
            </JacoButton>
          </Stack>
        ) : (
          <Breakdown
            data={current.data}
            dateStart={report.dateStart}
            filters={report.filters}
          />
        )}
      </AccordionDetails>
    </Accordion>
  );
}
