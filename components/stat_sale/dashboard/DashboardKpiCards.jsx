import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";

import { uiColors, uiRadii } from "@/design-system/shared/ui";

import { accountCoverageText, changeColor, formatChange, formatInt, formatMetric, formatPercent } from "./dashboardFormat";

const DASHBOARD_COLUMNS = {
  xs: "repeat(auto-fit, minmax(160px, 1fr))",
  xl: "repeat(7, minmax(0, 1fr))",
};

function Change({ label, value }) {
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
        {value === null || value === undefined ? "" : "%"}
      </Box>
    </Box>
  );
}

/**
 * Строка карточек: выбранная управляет графиком и рейтингом городов/кафе.
 * count и columns — число карточек и сетка; firstCardSx — место первой карточки в сетке.
 */
export default function DashboardKpiCards({
  cards,
  selected,
  onSelect,
  loading,
  count = 7,
  columns = DASHBOARD_COLUMNS,
  firstCardSx,
}) {
  const gridSx = { display: "grid", gridTemplateColumns: columns, gap: 1.5 };

  if (!cards?.length) {
    return (
      <Box sx={gridSx}>
        {Array.from({ length: count }, (_, index) => (
          <Skeleton
            key={index}
            variant="rounded"
            height={178}
            animation={loading ? "pulse" : false}
            sx={index === 0 ? firstCardSx : undefined}
          />
        ))}
      </Box>
    );
  }

  return (
    <Box
      sx={{ ...gridSx, opacity: loading ? 0.55 : 1, transition: "opacity 0.2s" }}
      role="group"
      aria-label="Ключевые показатели"
    >
      {cards.map((card, index) => {
        const isSelected = card.key === selected;
        const isEfficiency = card.key === "efficiency";
        const hasTarget = card.target !== null && card.target !== undefined;

        return (
          <ButtonBase
            key={card.key}
            onClick={() => onSelect(card.key)}
            aria-pressed={isSelected}
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "stretch",
              justifyContent: "flex-start",
              gap: 1.25,
              minHeight: 178,
              p: 1.75,
              textAlign: "left",
              borderRadius: uiRadii.lg,
              border: `2px solid ${isSelected ? uiColors.primary : uiColors.border}`,
              backgroundColor: isSelected ? uiColors.primarySoft : uiColors.surface,
              transition: "border-color 0.15s, background-color 0.15s",
              "&:hover": {
                borderColor: isSelected ? uiColors.primary : uiColors.textSubtle,
              },
              "&.Mui-focusVisible": {
                outline: `3px solid ${uiColors.primarySoft}`,
                outlineOffset: 2,
              },
              ...(index === 0 ? firstCardSx : null),
            }}
          >
            <Typography component="div" sx={{ fontSize: 15, fontWeight: 600, color: uiColors.textStrong }}>
              {card.title}
            </Typography>
            <Typography
              component="div"
              sx={{
                fontSize: isEfficiency ? { xs: 34, xl: 40 } : { xs: 26, xl: 28 },
                lineHeight: 1.1,
                fontWeight: 700,
                color: uiColors.primary,
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
                ...(isEfficiency ? { my: "auto" } : null),
              }}
            >
              {formatMetric(card.key, card.fact)}
            </Typography>
            {card.key === "orders_per_client" && card.coverage !== undefined && (
              <Typography component="div" sx={{ fontSize: 13, color: uiColors.text }}>
                {accountCoverageText(card.coverage)}
              </Typography>
            )}

            {hasTarget ? (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 13,
                    color: uiColors.text,
                  }}
                >
                  <span>Цель</span>
                  <Box
                    component="span"
                    sx={{ color: uiColors.textStrong, fontVariantNumeric: "tabular-nums" }}
                  >
                    {formatInt(card.target)}
                  </Box>
                </Box>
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
                        width: `${Math.min(Math.max(Number(card.progress) || 0, 0), 100)}%`,
                        borderRadius: 4,
                        backgroundColor: uiColors.primary,
                      }}
                    />
                  </Box>
                  <Typography
                    component="div"
                    sx={{
                      minWidth: 42,
                      textAlign: "right",
                      fontSize: 13,
                      fontWeight: 600,
                      color: uiColors.dangerHover,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {card.progress === null || card.progress === undefined
                      ? "—"
                      : `${formatPercent(card.progress)}%`}
                  </Typography>
                </Box>
              </Box>
            ) : null}

            <Box
              sx={{
                mt: isEfficiency ? 0 : "auto",
                display: "flex",
                flexWrap: "wrap",
                gap: "4px 14px",
                fontSize: 13,
                color: uiColors.text,
              }}
            >
              <Change
                label="м/м"
                value={card.mom}
              />
              <Change
                label="г/г"
                value={card.yoy}
              />
            </Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
