import { useEffect, useState } from "react";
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
import { uiColors } from "@/design-system/shared/tokens";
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

function FunnelChart({ steps, groups, device, dateStart }) {
  const rows = steps
    .filter((step) => step.key !== "fulfillment" || device === "desktop")
    .map((step) => {
      let visits = 0;
      let events = 0;
      for (const group of groups) {
        visits += group.counts[step.key]?.visits ?? 0;
        events += group.counts[step.key]?.events ?? 0;
      }
      return { ...step, visits, events, partial: step.available_from > dateStart };
    });
  const entry = rows.find((row) => row.key === "visits");
  let previous = null;
  return (
    <Stack
      component="ol"
      spacing={2}
      sx={{ listStyle: "none", m: 0, p: 0 }}
    >
      {rows.map((row) => {
        const conversion =
          row.available &&
          !row.partial &&
          previous?.available &&
          !previous.partial &&
          previous.visits > 0
            ? row.visits / previous.visits
            : null;
        const from = previous?.label;
        if (!row.optional) previous = row;
        return (
          <Box
            component="li"
            key={row.key}
            sx={
              row.optional ? { borderLeft: "2px dashed", borderColor: "divider", pl: 2 } : undefined
            }
          >
            <Stack
              direction={{ xs: "column", sm: "row" }}
              sx={{ justifyContent: "space-between", gap: 0.5 }}
            >
              <Typography variant="subtitle2">
                {row.label}
                {row.optional ? " (при показе)" : ""}
                {row.available && row.partial && (
                  <Typography
                    component="span"
                    variant="caption"
                    color="text.secondary"
                  >
                    {" · Данные с "}
                    {dayjs(row.available_from).format("DD.MM.YYYY")}
                  </Typography>
                )}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
              >
                {row.available ? (
                  <>
                    Визиты: {number.format(row.visits)} · События: {number.format(row.events)}
                    {from ? (
                      <span title={`От этапа «${from}»`}>
                        {" · Конверсия: "}
                        {conversion === null ? "—" : percent.format(conversion)}
                      </span>
                    ) : row.visits > 0 && !row.partial ? (
                      " · 100% визитов"
                    ) : (
                      ""
                    )}
                  </>
                ) : (
                  "Нет данных"
                )}
              </Typography>
            </Stack>
            {row.available &&
              !row.partial &&
              entry?.available &&
              !entry.partial &&
              entry.visits > 0 && (
                <LinearProgress
                  aria-label={`Доля от всех визитов: ${row.label}`}
                  variant="determinate"
                  value={Math.min(100, (row.visits / entry.visits) * 100)}
                  sx={{
                    mt: 0.7,
                    height: 8,
                    borderRadius: 1,
                    bgcolor: uiColors.border,
                    "& .MuiLinearProgress-bar": {
                      bgcolor: row.key === "purchase" ? "success.main" : uiColors.primary,
                    },
                  }}
                />
              )}
          </Box>
        );
      })}
    </Stack>
  );
}

function Breakdown({ data, dateStart }) {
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
        />
      ) : (
        <Typography variant="body2">
          {data.steps.find((step) => step.key === "visits")?.available
            ? "За выбранный период и с этими фильтрами визитов нет."
            : "Нет данных за выбранный период."}
        </Typography>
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
      <AccordionDetails>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mb: 2 }}
        >
          Визиты по городу, периоду и UTM-меткам отчёта. Конверсия — доля визитов от предыдущего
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
          />
        )}
      </AccordionDetails>
    </Accordion>
  );
}
