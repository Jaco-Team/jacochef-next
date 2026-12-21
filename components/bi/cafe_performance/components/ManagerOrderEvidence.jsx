"use client";

import { Box, Stack, Typography } from "@mui/material";
import { JacoSurface } from "@/design-system/shared/ui";
import { CP_SPACE } from "../layout";
import { formatContestDate, formatContestDuration } from "../contest/model";
import { contestDateTime } from "../contest/ContestMeta";
import {
  FULL_DATES_HELP,
  managerMeasurementStatus,
  NO_KITCHEN_HELP,
  PREORDER_LIMIT_HELP,
  PREORDER_START_HELP,
} from "../contest/managerPresentation";

function preorderDelta(seconds) {
  if (!Number.isSafeInteger(seconds)) return "—";
  if (seconds === 0) return "Точно в срок";
  return `${seconds < 0 ? "Раньше" : "Позже"} на ${formatContestDuration(Math.abs(seconds))}`;
}

function thresholdTime(value) {
  if (typeof value !== "number" && typeof value !== "string") return "—";
  if (typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value.trim()))
    return value.trim();
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return "—";
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds) || seconds <= 0) return "—";
  if (seconds < 86400)
    return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
      .map((part) => String(part).padStart(2, "0"))
      .join(":");
  if (seconds < 1e9) return "—";
  const date = new Date(seconds * 1000);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("ru-RU", {
        timeZone: "Europe/Samara",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(date)
    : "—";
}
const wrapping = { minWidth: 0, overflowWrap: "anywhere", whiteSpace: "normal" };

function EvidenceFields({ items, fourColumns = false }) {
  return (
    <Box
      component="dl"
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "repeat(2, minmax(0, 1fr))",
          sm: `repeat(${fourColumns ? 4 : 3}, minmax(0, 1fr))`,
        },
        gap: CP_SPACE.component,
        m: 0,
      }}
    >
      {items.map(([label, value]) => (
        <Box
          key={label}
          sx={{ minWidth: 0 }}
        >
          <Typography
            component="dt"
            variant="body2"
            color="text.secondary"
            sx={{ ...wrapping, fontSize: 14 }}
          >
            {label}
          </Typography>
          <Typography
            component="dd"
            variant="body1"
            sx={{ ...wrapping, m: 0, mt: CP_SPACE.micro, fontSize: 16 }}
          >
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

export default function ManagerOrderEvidence({ order }) {
  if (!order) return null;
  const assignment =
    order.assignment_source === "main_user_day"
      ? "Ответственный за день"
      : order.assignment_source === "main_user_interval"
        ? "Интервал ответственности"
        : "—";
  const isPreorder = order.preorder === true;
  const noKitchen = order.measurement_source === "no_kitchen";
  const fullDates = order.measurement_source === "full_dates";
  const status = managerMeasurementStatus(order, "Не учитывается");
  const rawTimes = order.created_timestamp_raw != null || order.given_timestamp_raw != null;
  return (
    <JacoSurface
      component="section"
      aria-label="Замер заказа для конкурса"
      sx={{
        p: { xs: CP_SPACE.compact, sm: CP_SPACE.component },
        boxSizing: "border-box",
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      <Stack
        spacing={CP_SPACE.component}
        sx={{ minWidth: 0 }}
      >
        <Stack
          direction="row"
          spacing={CP_SPACE.related}
          useFlexGap
          sx={{
            alignItems: "baseline",
            justifyContent: "space-between",
            flexWrap: "wrap",
            minWidth: 0,
          }}
        >
          <Typography
            component="h3"
            variant="subtitle1"
            sx={{ fontWeight: 600, fontSize: 16 }}
          >
            Время и назначение
          </Typography>
          <Typography
            component="div"
            variant="body2"
            color="text.secondary"
            sx={{ fontWeight: 600, fontSize: 14, ...wrapping }}
          >
            {status}
          </Typography>
        </Stack>
        {noKitchen && <Typography variant="body2">{NO_KITCHEN_HELP}</Typography>}
        {fullDates && <Typography variant="body2">{FULL_DATES_HELP}</Typography>}
        <EvidenceFields
          fourColumns
          items={[
            ...(noKitchen
              ? [["Оформлен", contestDateTime(order.created_at)]]
              : [
                  ["Время для порога 40 минут", formatContestDuration(order.over_40_duration_seconds)],
                  ["Время отдачи", formatContestDuration(order.handoff_seconds)],
                ]),
            ["Дата результата", formatContestDate(order.date)],
            ["Назначение", assignment],
          ]}
        />
        {isPreorder ? (
          <EvidenceFields
            items={[
              ["Назначено на", contestDateTime(order.preorder_at)],
              ["Выдан кухней", contestDateTime(order.given_at)],
              ["Отклонение от срока", preorderDelta(order.preorder_delta_seconds)],
            ]}
          />
        ) : null}
        {!noKitchen && <Box
          component="details"
          sx={{ minWidth: 0 }}
        >
          <Typography
            component="summary"
            variant="body2"
            sx={{ cursor: "pointer" }}
          >
            {isPreorder ? "Как рассчитано время предзаказа" : "Время оформления и выдачи"}
          </Typography>
          <Stack
            spacing={CP_SPACE.component}
            sx={{ pt: CP_SPACE.related, minWidth: 0 }}
          >
            {!fullDates && <Typography
              component="div"
              variant="body2"
              sx={wrapping}
            >
              {isPreorder
                ? `${PREORDER_START_HELP} Замер заканчивается при выдаче кухней. ${PREORDER_LIMIT_HELP} В среднее входят и предзаказы, выданные вовремя.`
                : "Для порога и времени отдачи используются разные записи оформления и выдачи. Показатели могут различаться."}
            </Typography>}
            <EvidenceFields
              items={
                isPreorder
                  ? [
                      ["Выход на стол", contestDateTime(order.table_started_at)],
                      ["Начало приготовления", contestDateTime(order.first_item_started_at)],
                      ["Начало замера", contestDateTime(order.measurement_started_at)],
                      ["Оформлен", contestDateTime(order.created_at)],
                    ]
                  : [
                      ["Оформлен", contestDateTime(order.created_at)],
                      ["Выдан", contestDateTime(order.given_at)],
                    ]
              }
            />
            {!isPreorder && rawTimes ? (
              <Box
                component="details"
                sx={{ minWidth: 0 }}
              >
                <Typography
                  component="summary"
                  variant="body2"
                  sx={{ cursor: "pointer" }}
                >
                  {fullDates ? "Исходное время в графике" : "Время для проверки порога"}
                </Typography>
                <Box sx={{ pt: CP_SPACE.related }}>
                  <EvidenceFields
                    items={[
                      ["Оформление", thresholdTime(order.created_timestamp_raw)],
                      ["Выдача", thresholdTime(order.given_timestamp_raw)],
                    ]}
                  />
                </Box>
              </Box>
            ) : null}
          </Stack>
        </Box>}
      </Stack>
    </JacoSurface>
  );
}
