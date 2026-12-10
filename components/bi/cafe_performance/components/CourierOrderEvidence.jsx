"use client";

import { Box, Stack, Typography } from "@mui/material";
import { JacoSurface } from "@/design-system/shared/ui";
import { CP_SPACE } from "../layout";
import { formatContestDate } from "../contest/model";
import { contestEventSourceName } from "../contest/qualityPresentation";

export default function CourierOrderEvidence({ order }) {
  if (!order) return null;
  const marker =
    order.given_time_present === true ? "Есть" : order.given_time_present === false ? "Нет" : "—";
  const fields = [
    ["Дата в конкурсе", formatContestDate(order.event_date ?? order.date)],
    ...(Object.hasOwn(order, "given_time_present") ? [["Метка выдачи", marker]] : []),
    ...(order.source ? [["Источник", contestEventSourceName(order.source)]] : []),
  ];
  return (
    <JacoSurface
      component="section"
      aria-label="Заказ курьера в конкурсе"
      sx={{
        p: { xs: CP_SPACE.compact, sm: CP_SPACE.component },
        minWidth: 0,
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      <Stack spacing={CP_SPACE.related}>
        <Typography
          component="h3"
          variant="subtitle1"
          sx={{ fontWeight: 600, fontSize: 16 }}
        >
          Данные конкурса
        </Typography>
        <Box
          component="dl"
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: CP_SPACE.component,
            m: 0,
          }}
        >
          {fields.map(([label, value]) => (
            <Box
              key={label}
              sx={{ minWidth: 0 }}
            >
              <Typography
                component="dt"
                variant="body2"
                color="text.secondary"
                sx={{ fontSize: 14 }}
              >
                {label}
              </Typography>
              <Typography
                component="dd"
                variant="body1"
                sx={{ m: 0, mt: CP_SPACE.micro, fontSize: 16, overflowWrap: "anywhere" }}
              >
                {value}
              </Typography>
            </Box>
          ))}
        </Box>
      </Stack>
    </JacoSurface>
  );
}
