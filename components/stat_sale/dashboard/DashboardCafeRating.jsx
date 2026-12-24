import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import { uiColors } from "@/design-system/shared/ui";

import {
  changeColor,
  formatAccountNumber,
  formatChange,
  formatInt,
  formatPercent,
  splitPointName,
} from "./dashboardFormat";

const DEFAULT_VALUE_COLUMN = { header: "Кол-во, шт.", format: formatInt };
// null — столбец значения не нужен: эффективность уже показана рядом с названием.
const VALUE_COLUMNS = {
  efficiency: null,
  orders: { header: "Заказы, шт.", format: formatInt },
  rolls: { header: "Роллы, шт.", format: formatInt },
  pizza: { header: "Пицца, шт.", format: formatInt },
  dishes: { header: "Блюда, шт.", format: formatInt },
  revenue: { header: "Выручка, ₽", format: formatInt },
  avg_check: { header: "Ср. чек, ₽", format: formatInt },
  // Без минимальной ширины длинный заголовок разбивается по одному слову на строку.
  orders_per_client: {
    header: "Ср. заказ на акт. акк.",
    format: formatAccountNumber,
    headerMinWidth: 84,
  },
};

const CHANGE_COLUMNS = [
  { key: "mom", label: "м/м, %" },
  { key: "yoy", label: "г/г, %" },
];

const NAME_MIN_WIDTH = 120;

// Отступы столбцов общие для шапки и строк: 20px после полосы прогресса, 16px между числами.
const NAME_CELL_PADDING = { pl: 0.75, pr: 0 };
const VALUE_CELL_PADDING = { pl: 2.5, pr: 0 };
const changeCellPadding = (index, hasValueColumn) => ({
  pl: index === 0 && !hasValueColumn ? 2.5 : 2,
  pr: index === CHANGE_COLUMNS.length - 1 ? 0.75 : 0,
});

const visuallyHiddenSx = {
  position: "absolute",
  width: "1px",
  height: "1px",
  m: "-1px",
  p: 0,
  border: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};

// Размер шрифта ячеек задаётся на Table и TableHead: внутри .v2-module у th/td font-size: inherit !important.
const headCellSx = {
  pt: 0,
  pb: 1,
  lineHeight: 1.3,
  whiteSpace: "nowrap",
  fontWeight: 600,
  color: uiColors.text,
  verticalAlign: "bottom",
  borderBottomColor: uiColors.borderLight,
};

const cellSx = {
  py: 1,
  borderBottom: "none",
};

const numberCellSx = {
  ...cellSx,
  fontWeight: 600,
  color: uiColors.textStrong,
  whiteSpace: "nowrap",
  fontVariantNumeric: "tabular-nums",
};

const selectedRowSx = {
  "& > th, & > td": { backgroundColor: uiColors.primarySoft },
  "& > th": { borderTopLeftRadius: 10, borderBottomLeftRadius: 10 },
  "& > td:last-of-type": { borderTopRightRadius: 10, borderBottomRightRadius: 10 },
};

const isEmpty = (value) => value === null || value === undefined;

function compareDesc(aVal, bVal) {
  const aEmpty = isEmpty(aVal);
  const bEmpty = isEmpty(bVal);
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  return Number(bVal) - Number(aVal);
}

function RatingRow({ rank, title, fullTitle, selected, values, byEfficiency, valueColumn }) {
  const progress = Math.min(Math.max(Number(values.efficiency) || 0, 0), 100);

  return (
    <TableRow sx={selected ? selectedRowSx : undefined}>
      <TableCell
        component="th"
        scope="row"
        sx={{ ...cellSx, ...NAME_CELL_PADDING, width: "100%", maxWidth: 0 }}
      >
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
          {!isEmpty(rank) ? (
            <Typography
              component="div"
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
            component="div"
            sx={{
              flex: 1,
              minWidth: 0,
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
          {byEfficiency ? (
            <Typography
              component="div"
              sx={{
                flexShrink: 0,
                fontSize: 14,
                fontWeight: 600,
                color: uiColors.textStrong,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {isEmpty(values.efficiency) ? "—" : `${formatPercent(values.efficiency)}%`}
            </Typography>
          ) : null}
        </Box>

        {byEfficiency ? (
          <Box
            aria-hidden="true"
            sx={{
              mt: 0.75,
              height: 6,
              borderRadius: "3px",
              backgroundColor: selected ? uiColors.borderLight : uiColors.surfaceMuted,
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                height: "100%",
                width: `${progress}%`,
                borderRadius: "3px",
                backgroundColor: uiColors.primary,
              }}
            />
          </Box>
        ) : null}
      </TableCell>

      {valueColumn ? (
        <TableCell
          align="right"
          sx={{ ...numberCellSx, ...VALUE_CELL_PADDING }}
        >
          {isEmpty(values.fact) ? "—" : valueColumn.format(values.fact)}
        </TableCell>
      ) : null}

      {CHANGE_COLUMNS.map(({ key }, index) => (
        <TableCell
          key={key}
          align="right"
          sx={{
            ...numberCellSx,
            ...changeCellPadding(index, Boolean(valueColumn)),
            color: changeColor(values[key]),
          }}
        >
          {formatChange(values[key])}
        </TableCell>
      ))}
    </TableRow>
  );
}

function CityBandRow({ name, colSpan, first }) {
  return (
    <TableRow>
      <TableCell
        component="th"
        scope="rowgroup"
        colSpan={colSpan}
        sx={{ p: 0, pt: first ? 1 : 1.5, pb: 0.5, borderBottom: "none" }}
      >
        <Typography
          component="div"
          sx={{
            px: 0.75,
            py: 0.75,
            borderRadius: "8px",
            backgroundColor: uiColors.surfaceMuted,
            fontSize: 14,
            fontWeight: 700,
            color: uiColors.textStrong,
          }}
        >
          {name}
        </Typography>
      </TableCell>
    </TableRow>
  );
}

function RatingTable({ nameLabel, caption, valueColumn, children }) {
  return (
    <TableContainer sx={{ overflowX: "auto" }}>
      <Table
        size="small"
        sx={{ borderCollapse: "separate", borderSpacing: 0, fontSize: 14 }}
      >
        <TableHead sx={{ fontSize: 13 }}>
          <TableRow>
            <TableCell sx={{ ...headCellSx, ...NAME_CELL_PADDING }}>
              <Box sx={{ position: "relative", minWidth: NAME_MIN_WIDTH }}>
                <Box sx={visuallyHiddenSx}>{nameLabel}</Box>
                {caption}
              </Box>
            </TableCell>
            {valueColumn ? (
              <TableCell
                align="right"
                sx={{
                  ...headCellSx,
                  ...VALUE_CELL_PADDING,
                  whiteSpace: valueColumn.headerMinWidth ? "normal" : "nowrap",
                }}
              >
                <Box sx={{ minWidth: valueColumn.headerMinWidth }}>{valueColumn.header}</Box>
              </TableCell>
            ) : null}
            {CHANGE_COLUMNS.map(({ key, label }, index) => (
              <TableCell
                key={key}
                align="right"
                sx={{ ...headCellSx, ...changeCellPadding(index, Boolean(valueColumn)) }}
              >
                {label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        {children}
      </Table>
    </TableContainer>
  );
}

/**
 * Рейтинг городов или кафе по выбранной карточке: факт, м/м и г/г.
 * Процент и полоса — эффективность / выполнение плана; для карточек без плана их нет, порядок — по г/г.
 * rows — готовый список одного уровня (города сети или кафе одного города) вместо cities и cafes.
 */
export default function DashboardCafeRating({
  cities,
  cafes,
  rows,
  nameLabel = "Город",
  metric,
  ratingBy,
  mode = "cities",
}) {
  const byEfficiency = ratingBy === "efficiency";
  const valueColumn = metric in VALUE_COLUMNS ? VALUE_COLUMNS[metric] : DEFAULT_VALUE_COLUMN;
  const planCaption = byEfficiency ? "Выполнение, %" : null;
  const caption = metric === "efficiency" ? "Эффективность, %" : planCaption;
  const columnCount = 1 + (valueColumn ? 1 : 0) + CHANGE_COLUMNS.length;

  const extractValues = (item) => item?.metrics?.[metric] ?? {};
  const extractValue = (item) => {
    const values = extractValues(item);
    return byEfficiency ? values.efficiency : values.yoy;
  };

  const sortedCities = [...(rows ?? cities ?? [])]
    .map((city) => ({ city, value: extractValue(city) }))
    .sort((a, b) => compareDesc(a.value, b.value));

  if (rows || mode === "cities") {
    return (
      <RatingTable
        nameLabel={nameLabel}
        caption={caption}
        valueColumn={valueColumn}
      >
        <TableBody>
          {sortedCities.map(({ city }, index) => (
            <RatingRow
              key={city.key ?? city.city_id ?? city.name ?? index}
              rank={index + 1}
              title={city.name}
              selected={city.selected}
              values={extractValues(city)}
              byEfficiency={byEfficiency}
              valueColumn={valueColumn}
            />
          ))}
        </TableBody>
      </RatingTable>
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

  return (
    <RatingTable
      nameLabel="Кафе"
      caption={caption}
      valueColumn={valueColumn}
    >
      {groups.map((group, groupIndex) => (
        <TableBody key={group.key}>
          <CityBandRow
            name={group.cityName}
            colSpan={columnCount}
            first={groupIndex === 0}
          />
          {group.rows.map(({ cafe }) => (
            <RatingRow
              key={cafe.point_id ?? cafe.name}
              title={cafe.short_name || splitPointName(cafe.name).name || cafe.name}
              fullTitle={cafe.name}
              selected={cafe.selected}
              values={extractValues(cafe)}
              byEfficiency={byEfficiency}
              valueColumn={valueColumn}
            />
          ))}
        </TableBody>
      ))}
    </RatingTable>
  );
}
