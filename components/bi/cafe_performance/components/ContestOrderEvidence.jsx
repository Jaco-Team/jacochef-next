"use client";

import { Box, Stack, Typography } from "@mui/material";
import { JacoSurface } from "@/design-system/shared/ui";
import { CP_SPACE } from "../layout";
import { formatContestDate, formatContestNumber } from "../contest/model";
import { contestDateTime } from "../contest/ContestMeta";
import { contestEventSourceName, qualityReason } from "../contest/qualityPresentation";

const plainText = (value) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";
const wrapping = {
  minWidth: 0,
  overflowWrap: "anywhere",
  wordBreak: "break-word",
  whiteSpace: "pre-wrap",
};

function groupedEvents(events) {
  const groups = new Map();
  for (const event of Array.isArray(events) ? events : []) {
    if (!event || typeof event !== "object" || Array.isArray(event)) continue;
    const key = JSON.stringify([
      event.name ?? null,
      event.kind ?? null,
      event.source ?? null,
      event.event_date ?? event.date ?? null,
      event.confirmed_at ?? null,
    ]);
    const raw = event.quantity;
    const quantity =
      raw !== null && raw !== undefined && String(raw).trim() !== "" && Number.isFinite(Number(raw))
        ? Number(raw)
        : null;
    const group = groups.get(key);
    if (!group)
      groups.set(key, { ...event, quantity, reasons: event.reason ? [event.reason] : [] });
    else {
      group.quantity =
        group.quantity === null || quantity === null ? null : group.quantity + quantity;
      if (event.reason && !group.reasons.includes(event.reason)) group.reasons.push(event.reason);
    }
  }
  return [...groups.values()];
}

export default function ContestOrderEvidence({ events, report }) {
  const items = groupedEvents(events);
  const reportDate = plainText(report?.date_time_desc);
  const problem = plainText(report?.order_desc);
  const decision = plainText(report?.text_win);
  const formattedReportDate = contestDateTime(reportDate);
  return (
    <Stack
      spacing={CP_SPACE.component}
      sx={{ minWidth: 0, maxWidth: "100%" }}
    >
      {items.map((event, index) => (
        <JacoSurface
          component="section"
          aria-label={`Событие конкурса: ${event.name || "—"}`}
          key={`${event.source}-${event.event_id}-${index}`}
          sx={{
            p: { xs: CP_SPACE.compact, sm: CP_SPACE.component },
            boxSizing: "border-box",
            minWidth: 0,
            maxWidth: "100%",
          }}
        >
          <Stack spacing={CP_SPACE.related}>
            <Typography
              component="h3"
              variant="subtitle1"
              sx={{ ...wrapping, fontWeight: 600 }}
            >
              {event.name || "—"}
            </Typography>
            <Box
              component="dl"
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "repeat(2, minmax(0, 1fr))",
                  sm: "repeat(4, minmax(0, 1fr))",
                },
                gap: CP_SPACE.related,
                m: 0,
              }}
            >
              {[
                ["Дата события", formatContestDate(event.event_date ?? event.date)],
                ["Подтверждено", contestDateTime(event.confirmed_at)],
                ["Количество", formatContestNumber(event.quantity, 0)],
                ["Источник", contestEventSourceName(event.source)],
              ].map(([label, value]) => (
                <Box
                  key={label}
                  sx={{ minWidth: 0 }}
                >
                  <Typography
                    component="dt"
                    variant="caption"
                    color="text.secondary"
                  >
                    {label}
                  </Typography>
                  <Typography
                    component="dd"
                    variant="body2"
                    sx={{ ...wrapping, m: 0 }}
                  >
                    {value}
                  </Typography>
                </Box>
              ))}
            </Box>
            {event.reasons.map((reason) => (
              <Typography
                key={reason}
                component="div"
                variant="body2"
                sx={wrapping}
              >
                {qualityReason(reason)}
              </Typography>
            ))}
          </Stack>
        </JacoSurface>
      ))}
      {reportDate || problem || decision ? (
        <JacoSurface
          component="section"
          aria-label="Обращение по заказу"
          sx={{
            p: { xs: CP_SPACE.compact, sm: CP_SPACE.component },
            boxSizing: "border-box",
            minWidth: 0,
            maxWidth: "100%",
            bgcolor: "background.paper",
          }}
        >
          <Stack spacing={CP_SPACE.component}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={CP_SPACE.related}
              sx={{
                justifyContent: "space-between",
                alignItems: { xs: "flex-start", sm: "baseline" },
                minWidth: 0,
              }}
            >
              <Typography
                component="h3"
                variant="subtitle1"
                sx={{ fontWeight: 600, fontSize: 16 }}
              >
                Обращение по заказу
              </Typography>
              {reportDate ? (
                <Typography
                  component="div"
                  variant="body2"
                  color="text.secondary"
                  sx={{ ...wrapping, fontSize: 14, textAlign: { xs: "left", sm: "right" } }}
                >
                  {formattedReportDate === "—" ? reportDate : formattedReportDate}
                </Typography>
              ) : null}
            </Stack>
            {[
              ["Проблема", problem],
              ["Решение", decision],
            ]
              .filter(([, value]) => value)
              .map(([label, value], index) => (
                <Stack
                  key={label}
                  spacing={CP_SPACE.micro}
                  sx={{
                    minWidth: 0,
                    ...(index
                      ? { pt: CP_SPACE.component, borderTop: 1, borderColor: "divider" }
                      : {}),
                  }}
                >
                  <Typography
                    component="div"
                    variant="body2"
                    color="text.secondary"
                    sx={{ fontSize: 14 }}
                  >
                    {label}
                  </Typography>
                  <Typography
                    component="div"
                    variant="body1"
                    sx={{ ...wrapping, fontSize: 16, lineHeight: 1.5 }}
                  >
                    {value}
                  </Typography>
                </Stack>
              ))}
          </Stack>
        </JacoSurface>
      ) : null}
    </Stack>
  );
}
