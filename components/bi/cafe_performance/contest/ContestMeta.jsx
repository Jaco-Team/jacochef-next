"use client";

import { useId, useState } from "react";
import { Box, Button, ButtonBase, Collapse, Stack, Typography } from "@mui/material";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import { JacoStatusChip } from "@/design-system/shared/ui";
import { uiTypography } from "@/design-system/shared/tokens";
import SectionHeading from "../components/SectionHeading";
import { CP_RADIUS, CP_SPACE } from "../layout";
import { formatContestDate } from "./model";
import styles from "./ContestPodium.module.css";

const STATUS = {
  complete: { label: "Данные полные", tone: "success" },
  partial: { label: "Неполные данные", tone: "warning" },
  pending: { label: "Требуется проверка", tone: "warning" },
  error: { label: "Ошибка данных", tone: "danger" },
  verified_empty: { label: "Подтверждённый пустой день", tone: "success" },
  missing: { label: "Нет сведений", tone: "warning" },
};
const ELIGIBILITY = {
  eligible: { label: "Допущен", tone: "success" },
  ineligible: { label: "Не допущен", tone: "neutral" },
  pending: { label: "Требуется проверка", tone: "warning" },
};

export function ContestStatus({ value, eligibility = false, label }) {
  const state = (eligibility ? ELIGIBILITY : STATUS)[value] || {
    label: "Состояние не определено",
    tone: "warning",
  };
  return (
    <JacoStatusChip
      {...state}
      label={label || state.label}
      variant="soft"
    />
  );
}

export function contestPeriodLabel(period) {
  if (!period?.date_start || !period?.date_end) return "Не установлен";
  const start = formatContestDate(period.date_start);
  const end = formatContestDate(period.date_end);
  return period.date_start === period.date_end ? start : `${start} — ${end}`;
}

export function contestDateTime(value) {
  if (typeof value !== "string") return "—";
  if (/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const time = new Date(value);
    if (!Number.isFinite(time.getTime())) return "—";
    return new Intl.DateTimeFormat("ru-RU", {
      timeZone: "Europe/Samara",
      dateStyle: "short",
      timeStyle: "medium",
    }).format(time);
  }
  const date = formatContestDate(value);
  const time = value.match(/[ T](\d{2}:\d{2}(?::\d{2})?)/)?.[1];
  return date === "—" ? date : time ? `${date} ${time}` : date;
}

export function contestSamePeriod(first, second) {
  return Boolean(
    first?.date_start &&
    first?.date_end &&
    second?.date_start &&
    second?.date_end &&
    first.date_start === second.date_start &&
    first.date_end === second.date_end,
  );
}

export function contestUpdatedAt(value, period) {
  if (typeof value !== "string") return "—";
  let date;
  let time;
  if (/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) return "—";
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Samara",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(parsed)
        .map((part) => [part.type, part.value]),
    );
    date = `${parts.year}-${parts.month}-${parts.day}`;
    time = `${parts.hour}:${parts.minute}`;
  } else {
    const parsed = value.match(/^(\d{4}-\d{2}-\d{2})[ T]([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
    if (!parsed || formatContestDate(parsed[1]) === "—") return "—";
    date = parsed[1];
    time = `${parsed[2]}:${parsed[3]}`;
  }
  return period?.date_start === date && period?.date_end === date
    ? time
    : `${formatContestDate(date)}, ${time}`;
}

export function contestIndividualReason(value, warnings, partial) {
  let reason = typeof value === "string" ? value : "";
  contestWarningItems(warnings).forEach((item) => {
    reason = reason.replaceAll(item.message, "");
  });
  if (warnings.some((item) => item?.code === "hours_unconfirmed"))
    reason = reason.replaceAll("Нет полного подтверждённого отработанного времени.", "");
  if (partial && warnings.length)
    reason = reason.replaceAll("Данные кафе неполны; подробности приведены в предупреждениях.", "");
  return reason.trim();
}

export function contestResultStatus(dataStatus, preliminary = false) {
  if (dataStatus === "error") return { value: "error", label: "Ошибка данных" };
  if (!["complete", "verified_empty"].includes(dataStatus))
    return { value: "partial", label: "Неполные данные" };
  if (preliminary) return { value: "pending", label: "Предварительный результат" };
  return { value: "complete", label: "Данные полные" };
}

export function contestWarningItems(warnings = []) {
  const grouped = new Map();
  if (!Array.isArray(warnings)) return [];
  warnings.forEach((warning) => {
    if (warning?.code === "rules_provisional") return;
    const message =
      typeof warning === "string" ? warning : warning?.message || "Сведения требуют проверки.";
    const key = JSON.stringify([warning?.point_id ?? null, message]);
    const item = grouped.get(key) || {
      message,
      code: warning?.code,
      point_id: warning?.point_id,
      dates: [],
      issues: [],
    };
    if (warning?.date && !item.dates.includes(warning.date)) item.dates.push(warning.date);
    (Array.isArray(warning?.issues) ? warning.issues : []).forEach((issue) => {
      if (typeof issue?.message !== "string" || !issue.message.trim()) return;
      if (
        !item.issues.some(
          (known) =>
            known.employee_id === issue.employee_id &&
            known.employee_name === issue.employee_name &&
            known.message === issue.message,
        )
      )
        item.issues.push({ ...issue });
    });
    grouped.set(key, item);
  });
  return [...grouped.values()].map((item) => ({ ...item, dates: item.dates.sort() }));
}

export function contestCalculationItems(
  meta,
  point,
  warnings = [],
  { displayedPeriod = null } = {},
) {
  const items = contestWarningItems(warnings);
  const requested = meta?.requested_period;
  const available = point?.available_period;
  const hasAvailable = Boolean(available?.date_start && available?.date_end);
  if (
    hasAvailable &&
    !contestSamePeriod(available, requested) &&
    !contestSamePeriod(available, displayedPeriod)
  ) {
    items.unshift({ message: `Доступные даты: ${contestPeriodLabel(available)}`, dates: [] });
  } else if (point && !hasAvailable && !items.length && !displayedPeriod) {
    items.push({ message: "Данные за выбранный период не подтверждены.", dates: [] });
  }
  const calculated = meta?.calculated_period;
  const pointHasCalculatedPeriod = (Array.isArray(meta?.points) ? meta.points : []).some((item) =>
    contestSamePeriod(item.available_period, calculated),
  );
  if (
    calculated?.date_start &&
    calculated?.date_end &&
    !contestSamePeriod(requested, calculated) &&
    !contestSamePeriod(calculated, displayedPeriod) &&
    !pointHasCalculatedPeriod
  ) {
    items.push({
      message: `Доступный период расчёта: ${contestPeriodLabel(calculated)}`,
      dates: [],
    });
  }
  return items;
}

function ContestWarningContent({ item }) {
  const issues = Array.isArray(item.issues) ? item.issues : [];
  if (!issues.length)
    return (
      <Typography
        component="div"
        sx={{ ...uiTypography.label, lineHeight: 1.5, color: "text.primary" }}
      >
        {item.message}
      </Typography>
    );
  const employees = new Map();
  issues.forEach((issue) => {
    const key = JSON.stringify([issue.employee_id ?? null, issue.employee_name ?? null]);
    const group = employees.get(key) || { name: issue.employee_name, messages: [] };
    if (!group.messages.includes(issue.message)) group.messages.push(issue.message);
    employees.set(key, group);
  });
  return (
    <Stack spacing={CP_SPACE.related}>
      {[...employees.entries()].map(([key, employee]) => (
        <Stack
          key={key}
          spacing={CP_SPACE.micro}
        >
          {employee.name ? (
            <Typography
              component="div"
              sx={{ ...uiTypography.label, fontWeight: 600, color: "text.primary" }}
            >
              {employee.name}
            </Typography>
          ) : null}
          {employee.messages.map((message, index) => (
            <Typography
              component="div"
              key={index}
              sx={{ ...uiTypography.label, lineHeight: 1.5, color: "text.primary" }}
            >
              {message}
            </Typography>
          ))}
        </Stack>
      ))}
    </Stack>
  );
}

export function ContestEmployeeIssues({ issues = [] }) {
  const dates = new Map();
  issues.forEach((issue) => {
    const date = issue.date || "";
    const messages = dates.get(date) || [];
    if (!messages.includes(issue.message)) messages.push(issue.message);
    dates.set(date, messages);
  });
  if (!dates.size) return null;
  return (
    <Stack spacing={CP_SPACE.related}>
      {[...dates.entries()].map(([date, messages]) => (
        <Stack
          key={date}
          spacing={CP_SPACE.micro}
        >
          {date ? (
            <Typography
              component="div"
              sx={{ ...uiTypography.compactLabel, color: "text.secondary" }}
            >
              {formatContestDate(date)}
            </Typography>
          ) : null}
          {messages.map((message, index) => (
            <Typography
              component="div"
              key={index}
              sx={{ ...uiTypography.label, lineHeight: 1.5, color: "text.primary" }}
            >
              {message}
            </Typography>
          ))}
        </Stack>
      ))}
    </Stack>
  );
}

export function ContestWarnings({
  warnings = [],
  items: groupedItems,
  title = "Данные расчёта",
  expanded = false,
  banner,
}) {
  const [open, setOpen] = useState(Boolean(expanded));
  const id = useId();
  const items = Array.isArray(groupedItems) ? groupedItems : contestWarningItems(warnings);
  if (!items.length) return null;
  return (
    <Box>
      {banner ? (
        <ButtonBase
          className={styles.notice}
          id={`${id}-button`}
          aria-label={title}
          aria-expanded={open}
          aria-controls={`${id}-content`}
          data-status={banner.value}
          onClick={() => setOpen((value) => !value)}
        >
          <AccessTimeRoundedIcon fontSize="inherit" />
          <span><strong>{banner.label}</strong>{banner.summary}</span>
          <ChevronRightRoundedIcon fontSize="inherit" />
        </ButtonBase>
      ) : (
        <Button
          id={`${id}-button`}
          variant="text"
          aria-expanded={open}
          aria-controls={`${id}-content`}
          onClick={() => setOpen((value) => !value)}
          endIcon={open ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />}
          sx={{
            ...uiTypography.label,
            px: 0,
            py: CP_SPACE.micro,
            minWidth: 0,
            textTransform: "none",
            fontWeight: 600,
            borderRadius: 1,
            color: "text.secondary",
            "&:hover": { backgroundColor: "transparent", textDecoration: "underline" },
          }}
        >
          {title} ({items.length})
        </Button>
      )}
      <Collapse
        in={open}
        unmountOnExit
        id={`${id}-content`}
      >
        <Stack
          role="region"
          aria-labelledby={`${id}-button`}
          spacing={CP_SPACE.component}
          sx={{
            mt: CP_SPACE.related,
            p: CP_SPACE.component,
            bgcolor: "surface.muted",
            borderRadius: CP_RADIUS.control,
          }}
        >
          {items.map((item, index) => (
            <Stack
              key={index}
              spacing={CP_SPACE.micro}
            >
              {item.dates.length ? (
                <Typography
                  component="div"
                  sx={{ ...uiTypography.compactLabel, color: "text.secondary" }}
                >
                  {item.dates.map(formatContestDate).join(", ")}
                </Typography>
              ) : null}
              <ContestWarningContent item={item} />
            </Stack>
          ))}
        </Stack>
      </Collapse>
    </Box>
  );
}

export function ContestReasonList({ warnings = [], items: groupedItems }) {
  return (
    <ContestWarnings
      warnings={warnings}
      items={groupedItems}
    />
  );
}

export default function ContestMeta({
  meta,
  period,
  title = "Результаты конкурса",
  previousTitle,
  tools,
  podium = false,
  pointName,
  dirty = false,
  hideWarnings = false,
  hidePeriod = false,
}) {
  if (!meta && !period) return tools || null;
  const requested = period || meta?.requested_period;
  const unscopedWarnings = (Array.isArray(meta?.warnings) ? meta.warnings : []).filter(
    (item) => !item?.point_id,
  );
  const items = contestCalculationItems(meta, null, unscopedWarnings);
  const notice = dirty ? (
    <Stack
        direction="row"
        spacing={CP_SPACE.related}
        role="status"
        aria-live="polite"
        aria-label="Фильтры изменены"
        sx={{ gridColumn: { md: 2 }, alignItems: "center", minWidth: 0 }}
      >
        <ErrorOutlineRoundedIcon sx={{ fontSize: 20, color: "#c03", flexShrink: 0 }} />
        <Typography
          component="div"
          sx={{
            ...uiTypography.label,
            lineHeight: 1.5,
            color: "text.secondary",
            overflowWrap: "anywhere",
          }}
        >
          Фильтры изменены. Нажмите «Показать», чтобы обновить данные.
          {previousTitle ? ` Ниже показан рейтинг «${previousTitle}».` : null}
        </Typography>
      </Stack>
  ) : null;
  if (podium) {
    return (
      <Stack spacing={CP_SPACE.related}>
        <div className={styles.header}>
          <div>
            <h2>{title}</h2>
            {pointName ? (
              <div className={styles.location}><PlaceOutlinedIcon fontSize="inherit" />{pointName}</div>
            ) : null}
          </div>
          {tools}
        </div>
        {notice}
        {!hideWarnings ? <ContestWarnings items={items} /> : null}
      </Stack>
    );
  }
  return (
    <Stack spacing={CP_SPACE.related}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "max-content minmax(0, 1fr) max-content",
          },
          alignItems: "center",
          columnGap: CP_SPACE.group,
          rowGap: CP_SPACE.related,
          "& .MuiTypography-body2": {
            ...uiTypography.label,
            fontSize: `${uiTypography.label.fontSize}px !important`,
            lineHeight: 1.5,
            color: "text.secondary",
          },
        }}
      >
        <SectionHeading
          icon={<EmojiEventsRoundedIcon fontSize="small" />}
          iconColor="#B8860B"
          iconBg="#FFF6D6"
          title={title}
          subtitle={
            !hidePeriod && requested?.date_start && requested?.date_end
              ? `Период: ${contestPeriodLabel(requested)}`
              : undefined
          }
        />
        {notice}
        {meta?.calculated_at ? (
          <Stack
            direction="row"
            spacing={CP_SPACE.related}
            sx={{
              gridColumn: { md: 3 },
              justifySelf: { md: "end" },
              alignItems: "center",
              color: "text.secondary",
              whiteSpace: { md: "nowrap" },
            }}
          >
            <AccessTimeRoundedIcon sx={{ fontSize: 18, flexShrink: 0 }} />
            <Typography
              component="div"
              sx={{ ...uiTypography.label, lineHeight: 1.5, color: "text.secondary" }}
            >
              Рассчитано: {contestUpdatedAt(meta.calculated_at, requested)}
            </Typography>
          </Stack>
        ) : null}
      </Box>
      {tools}
      {!hideWarnings ? <ContestWarnings items={items} /> : null}
    </Stack>
  );
}
