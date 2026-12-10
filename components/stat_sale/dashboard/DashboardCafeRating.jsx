import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

import { uiColors } from "@/design-system/shared/ui";

import { changeColor, formatChange, formatPercent, splitPointName } from "./dashboardFormat";

function compareDesc(aVal, bVal) {
  const aEmpty = aVal === null || aVal === undefined;
  const bEmpty = bVal === null || bVal === undefined;
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  return Number(bVal) - Number(aVal);
}

function RatingRow({ rank, title, fullTitle, selected, value, byEfficiency, maxAbs }) {
  const hasValue = value !== null && value !== undefined;
  const width = !hasValue
    ? 0
    : byEfficiency
      ? Math.min(Math.max(Number(value) || 0, 0), 100)
      : Math.min((Math.abs(Number(value) || 0) / maxAbs) * 100, 100);
  const barColor = byEfficiency ? uiColors.primary : changeColor(value);
  const formattedValue = !hasValue
    ? "—"
    : byEfficiency
      ? `${formatPercent(value)}%`
      : `${formatChange(value)}%`;

  return (
    <Box
      component="li"
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 0.75,
        px: 1,
        py: 0.75,
        borderRadius: "10px",
        backgroundColor: selected ? uiColors.primarySoft : "transparent",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 1.25,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, minWidth: 0 }}>
          {rank !== null && rank !== undefined ? (
            <Typography
              component="span"
              sx={{
                minWidth: 16,
                flexShrink: 0,
                fontSize: 13,
                color: uiColors.text,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {rank}
            </Typography>
          ) : null}
          <Typography
            component="span"
            sx={{
              fontSize: 14,
              fontWeight: selected ? 700 : 500,
              color: uiColors.textStrong,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
            title={fullTitle || title}
          >
            {title}
          </Typography>
        </Box>
        <Typography
          component="span"
          sx={{
            flexShrink: 0,
            textAlign: "right",
            fontSize: 14,
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
            color: byEfficiency ? uiColors.textStrong : changeColor(value),
          }}
        >
          {formattedValue}
        </Typography>
      </Box>

      <Box
        sx={{
          height: 8,
          borderRadius: 4,
          backgroundColor: uiColors.surfaceMuted,
          overflow: "hidden",
        }}
      >
        <Box
          sx={{
            height: "100%",
            width: `${width}%`,
            borderRadius: 4,
            backgroundColor: barColor,
          }}
        />
      </Box>
    </Box>
  );
}

/** Рейтинг городов или кафе по выбранной карточке: эффективность / выполнение плана или г/г. */
export default function DashboardCafeRating({ cities, cafes, metric, ratingBy, mode = "cities" }) {
  const byEfficiency = ratingBy === "efficiency";

  const extractValue = (item) => {
    const values = item?.metrics?.[metric] ?? {};
    return byEfficiency ? values.efficiency : values.yoy;
  };

  const sortedCities = [...(cities ?? [])]
    .map((city) => ({ city, value: extractValue(city) }))
    .sort((a, b) => compareDesc(a.value, b.value));

  if (mode === "cities") {
    const maxAbs = Math.max(1, ...sortedCities.map((row) => Math.abs(Number(row.value) || 0)));

    return (
      <Box
        component="ol"
        sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 0.75 }}
      >
        {sortedCities.map(({ city, value }, index) => (
          <RatingRow
            key={city.city_id ?? city.name ?? index}
            rank={index + 1}
            title={city.name}
            selected={city.selected}
            value={value}
            byEfficiency={byEfficiency}
            maxAbs={maxAbs}
          />
        ))}
      </Box>
    );
  }

  const cityRankById = new Map();
  const cityRankByName = new Map();
  sortedCities.forEach(({ city }, index) => {
    if (city.city_id !== null && city.city_id !== undefined) {
      cityRankById.set(String(city.city_id), index);
    }
    if (city.name) {
      cityRankByName.set(city.name, index);
    }
  });

  const groupMap = new Map();
  (cafes ?? []).forEach((cafe) => {
    const cityTitle = cafe.city_name || splitPointName(cafe.name).city || "Город";
    const key =
      cafe.city_id !== null && cafe.city_id !== undefined
        ? `id:${cafe.city_id}`
        : `name:${cityTitle}`;

    if (!groupMap.has(key)) {
      const rank =
        cafe.city_id !== null &&
        cafe.city_id !== undefined &&
        cityRankById.has(String(cafe.city_id))
          ? cityRankById.get(String(cafe.city_id))
          : cityRankByName.get(cityTitle);

      groupMap.set(key, {
        key,
        cityName: cityTitle,
        rank,
        rows: [],
      });
    }

    groupMap.get(key).rows.push({ cafe, value: extractValue(cafe) });
  });

  const groups = Array.from(groupMap.values()).map((group) => {
    const rows = [...group.rows].sort((a, b) => compareDesc(a.value, b.value));
    return {
      ...group,
      rows,
      bestValue: rows[0]?.value ?? null,
    };
  });

  groups.sort((a, b) => {
    const aHasRank = a.rank !== undefined;
    const bHasRank = b.rank !== undefined;
    if (aHasRank && bHasRank) return a.rank - b.rank;
    if (aHasRank) return -1;
    if (bHasRank) return 1;
    return compareDesc(a.bestValue, b.bestValue);
  });

  const allCafeValues = groups.flatMap((group) =>
    group.rows.map((row) => Math.abs(Number(row.value) || 0)),
  );
  const maxAbs = Math.max(1, ...allCafeValues);

  return (
    <Box sx={{ display: "flex", flexDirection: "column" }}>
      {groups.map((group, groupIndex) => (
        <Box
          key={group.key}
          sx={{ mt: groupIndex > 0 ? 2 : 0 }}
        >
          <Typography
            component="h3"
            sx={{
              px: 1,
              mb: 0.5,
              fontSize: 16,
              fontWeight: 700,
              color: uiColors.textStrong,
            }}
          >
            {group.cityName}
          </Typography>
          <Box
            component="ul"
            sx={{
              listStyle: "none",
              m: 0,
              p: 0,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
            }}
          >
            {group.rows.map(({ cafe, value }) => (
              <RatingRow
                key={cafe.point_id ?? cafe.name}
                title={cafe.short_name || splitPointName(cafe.name).name || cafe.name}
                fullTitle={cafe.name}
                selected={cafe.selected}
                value={value}
                byEfficiency={byEfficiency}
                maxAbs={maxAbs}
              />
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
