import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";

import { JacoSurface, uiColors, uiRadii } from "@/design-system/shared/ui";

import { changeColor, formatChange, formatInt, formatPercent } from "./dashboardFormat";

const cardsGridSx = {
  display: "grid",
  gridTemplateColumns: {
    xs: "1fr",
    sm: "repeat(2, 1fr)",
    lg: "repeat(4, 1fr)",
  },
  gap: 2,
};

function ChangeItem({ label, value }) {
  const isEmpty = value === null || value === undefined;

  return (
    <Box
      component="span"
      sx={{ whiteSpace: "nowrap" }}
    >
      {label}{" "}
      <Box
        component="span"
        sx={{ color: changeColor(value), fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
      >
        {formatChange(value)}
        {isEmpty ? "" : "%"}
      </Box>
    </Box>
  );
}

/** Блок «Клиенты»: 4 карточки (Аккаунты, Активные, Новые, Ушедшие). */
export default function DashboardClientsBlock({ data, loading = false, error = "" }) {
  const items = data?.clients ?? [];
  const hasData = items.length > 0;

  return (
    <JacoSurface
      sx={{
        position: "relative",
        overflow: "hidden",
        boxSizing: "border-box",
        p: { xs: 2, md: 2.5 },
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      {loading && hasData ? (
        <LinearProgress
          sx={{ position: "absolute", top: 0, left: 0, right: 0, height: 3 }}
          color="error"
        />
      ) : null}

      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
        <Box
          sx={{
            width: 4,
            height: 20,
            borderRadius: 2,
            backgroundColor: uiColors.primary,
            flexShrink: 0,
          }}
        />
        <Typography
          component="h2"
          sx={{ fontSize: 18, lineHeight: 1.3, fontWeight: 700, color: uiColors.textStrong }}
        >
          Клиенты
        </Typography>
      </Box>

      {!hasData && loading ? (
        <Box sx={cardsGridSx}>
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton
              key={index}
              variant="rounded"
              height={148}
            />
          ))}
        </Box>
      ) : null}

      {!hasData && !loading ? (
        <Box
          sx={{
            minHeight: 120,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: uiColors.text,
            fontSize: 14,
            textAlign: "center",
          }}
        >
          {error || "Нет данных за выбранный период"}
        </Box>
      ) : null}

      {hasData ? (
        <Box
          sx={{
            ...cardsGridSx,
            opacity: loading ? 0.55 : 1,
            transition: "opacity 0.2s",
          }}
        >
          {items.map((item) => {
            const shareWidth = Math.min(Math.max(Number(item.share) || 0, 0), 100);

            return (
              <Box
                key={item.key}
                sx={{
                  border: `1px solid ${uiColors.border}`,
                  borderRadius: uiRadii.md,
                  p: 2,
                  display: "flex",
                  flexDirection: "column",
                  gap: 1.25,
                }}
              >
                <Typography
                  component="div"
                  sx={{ fontSize: 15, fontWeight: 600, color: uiColors.textStrong }}
                >
                  {item.title}
                </Typography>

                <Typography
                  component="div"
                  sx={{
                    fontSize: 28,
                    lineHeight: 1.1,
                    fontWeight: 700,
                    color: uiColors.primary,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {item.fact === null || item.fact === undefined ? "—" : formatInt(item.fact)}
                </Typography>

                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <Box
                    sx={{
                      flex: 1,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: uiColors.surfaceMuted,
                      overflow: "hidden",
                    }}
                  >
                    <Box
                      sx={{
                        height: "100%",
                        width: `${shareWidth}%`,
                        borderRadius: 4,
                        backgroundColor: uiColors.primary,
                      }}
                    />
                  </Box>
                  <Typography
                    component="div"
                    sx={{
                      minWidth: 40,
                      textAlign: "right",
                      fontSize: 13,
                      fontWeight: 600,
                      color: uiColors.primary,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {item.share === null || item.share === undefined
                      ? "—"
                      : `${formatPercent(item.share)}%`}
                  </Typography>
                </Box>

                <Box
                  sx={{
                    mt: "auto",
                    pt: 1,
                    borderTop: `1px solid ${uiColors.borderLight}`,
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 1.5,
                    fontSize: 13,
                    color: uiColors.text,
                  }}
                >
                  <ChangeItem
                    label="м/м"
                    value={item.mom}
                  />
                  <ChangeItem
                    label="г/г"
                    value={item.yoy}
                  />
                </Box>
              </Box>
            );
          })}
        </Box>
      ) : null}
    </JacoSurface>
  );
}
