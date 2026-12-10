"use client";

import { Box, Button, Stack, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { MyAutocomplite, MyDatePickerNew } from "@/ui/Forms";
import { CP_RADIUS, CP_SPACE } from "../layout";
import {
  contestDateBoundsHint,
  formatContestDate,
  getContestDateBounds,
  getSamaraDate,
  validDate,
  validateContestDateRange,
  validateContestPoints,
} from "../contest/model";

const PERIOD_NAMES = {
  day: "День",
  week: "Неделя",
  month: "Месяц",
};

const getPeriodName = (periodType) => PERIOD_NAMES[periodType] || periodType;

export default function PageFilters({
  filters,
  periodPresets,
  points,
  onFilterChange,
  onApply,
  contestConfig,
  reserveDateHelper = Boolean(contestConfig),
}) {
  const [, setBoundsDate] = useState(getSamaraDate);
  const refreshDateBounds = (event) => {
    if (event.currentTarget.contains(event.target)) setBoundsDate(getSamaraDate());
  };
  const bounds = contestConfig ? getContestDateBounds() : null;
  const contestNotStarted = Boolean(bounds?.unavailable && bounds.maxDate);
  const dateIssue = bounds ? validateContestDateRange(filters, bounds) : "";
  const fieldDateIssue = (value) => {
    if (!bounds) return "";
    if (bounds.unavailable) return contestDateBoundsHint(bounds);
    if (!validDate(value)) return "Укажите существующую дату.";
    return value < bounds.minDate || value > bounds.maxDate
      ? `Допустимо: ${formatContestDate(bounds.minDate)} — ${formatContestDate(bounds.maxDate)}.`
      : "";
  };
  const startDateIssue = fieldDateIssue(filters.date_start);
  const reversedDates =
    bounds &&
    !bounds.unavailable &&
    validDate(filters.date_start) &&
    validDate(filters.date_end) &&
    filters.date_start > filters.date_end;
  const endDateIssue = reversedDates
    ? "Дата начала позже даты окончания."
    : bounds?.unavailable
      ? ""
      : fieldDateIssue(filters.date_end);
  const fieldHelperSx = {
    "& .MuiFormHelperText-root": {
      fontSize: "12px !important",
      lineHeight: "16px",
      minHeight: 32,
      minWidth: 0,
      whiteSpace: "normal",
      overflowWrap: "anywhere",
      mt: CP_SPACE.micro,
      mb: 0,
    },
  };
  const pointIssue = bounds ? validateContestPoints(filters, points, contestConfig) : "";
  const availablePeriods = periodPresets?.length
    ? periodPresets
    : [{ period_type: filters.period_type || "day" }];

  const contestActive = Boolean(bounds);
  const dateStartValue = useMemo(
    () =>
      filters.date_start
        ? contestActive && !validDate(filters.date_start)
          ? dayjs("invalid")
          : dayjs(filters.date_start)
        : null,
    [filters.date_start, contestActive],
  );
  const dateEndValue = useMemo(
    () =>
      filters.date_end
        ? contestActive && !validDate(filters.date_end)
          ? dayjs("invalid")
          : dayjs(filters.date_end)
        : null,
    [filters.date_end, contestActive],
  );
  const minDate = useMemo(() => (bounds ? dayjs(bounds.minDate) : null), [bounds?.minDate]);
  const maxDate = useMemo(() => (bounds ? dayjs(bounds.maxDate) : null), [bounds?.maxDate]);

  return (
    <Box
      sx={{
        borderRadius: CP_RADIUS.card,
        p: 0,
      }}
    >
      <Stack
        direction={{ xs: "column", lg: "row" }}
        spacing={CP_SPACE.group}
        sx={{
          alignItems: { xs: "stretch", lg: reserveDateHelper ? "flex-start" : "center" },
          justifyContent: "space-between",
        }}
      >
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={CP_SPACE.component}
          useFlexGap
          sx={{
            alignItems: { xs: "stretch", sm: reserveDateHelper ? "flex-start" : "center" },
            flexWrap: "wrap",
            flex: 1,
            minWidth: 0,
          }}
        >
          <Box sx={{ minWidth: { xs: "100%", sm: 260 }, flex: { sm: 1 }, maxWidth: { sm: 420 } }}>
            <MyAutocomplite
              label="Кафе"
              multiple
              data={points}
              value={filters.point_list}
              func={(_, value) => onFilterChange("point_list", value)}
              getOptionLabel={(option) => option?.name || ""}
              isOptionEqualToValue={(option, value) => option?.id === value?.id}
            />
          </Box>

          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={CP_SPACE.component}
            useFlexGap
            sx={{
              alignItems: { xs: "stretch", sm: reserveDateHelper ? "flex-start" : "center" },
              flexWrap: "wrap",
            }}
          >
            <ToggleButtonGroup
              exclusive
              size="small"
              value={filters.period_type || ""}
              onChange={(_, value) => {
                if (value) onFilterChange("period_type", value);
              }}
              // sx={{
              //   backgroundColor: "action.hover",
              //   borderRadius: CP_RADIUS.control,
              //   p: CP_SPACE.micro,
              //   "& .MuiToggleButton-root": {
              //     border: 0,
              //     borderRadius: CP_RADIUS.control,
              //     px: CP_SPACE.compact,
              //     py: CP_SPACE.micro,
              //     textTransform: "none",
              //     fontWeight: 600,
              //     color: "text.secondary",
              //   },
              //   "& .MuiToggleButton-root.Mui-selected": {
              //     backgroundColor: "background.paper",
              //     color: "text.primary",
              //     boxShadow: "0 1px 2px rgba(16,24,40,0.06)",
              //   },
              //   "& .MuiToggleButton-root.Mui-selected:hover": {
              //     backgroundColor: "background.paper",
              //   },
              // }}
            >
              {availablePeriods.map((period) => (
                <ToggleButton
                  key={period.period_type}
                  value={period.period_type}
                >
                  {getPeriodName(period.period_type)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>

            <Stack
              spacing={CP_SPACE.related}
              direction={{ xs: "column", sm: "row" }}
              onFocusCapture={bounds ? refreshDateBounds : undefined}
              onClickCapture={bounds ? refreshDateBounds : undefined}
              sx={{
                width: { xs: "100%", sm: "auto" },
                minWidth: { xs: "100%", md: 220 },
              }}
            >
              <MyDatePickerNew
                label="Дата от"
                {...(reserveDateHelper
                  ? { helperText: startDateIssue || " ", sx: fieldHelperSx }
                  : {})}
                {...(bounds ? { error: Boolean(startDateIssue) && !contestNotStarted } : {})}
                // customActions
                value={dateStartValue}
                minDate={bounds ? minDate : undefined}
                maxDate={bounds ? maxDate : dateEndValue || dayjs()}
                disabled={bounds?.unavailable}
                func={(value) =>
                  onFilterChange("date_start", value ? dayjs(value).format("YYYY-MM-DD") : null)
                }
              />
              <MyDatePickerNew
                label="Дата до"
                {...(reserveDateHelper
                  ? { helperText: endDateIssue || " ", sx: fieldHelperSx }
                  : {})}
                {...(bounds ? { error: Boolean(endDateIssue) } : {})}
                // customActions
                value={dateEndValue}
                minDate={bounds ? minDate : dateStartValue || undefined}
                maxDate={bounds ? maxDate : dayjs()}
                disabled={bounds?.unavailable}
                func={(value) =>
                  onFilterChange("date_end", value ? dayjs(value).format("YYYY-MM-DD") : null)
                }
              />
            </Stack>
          </Stack>
        </Stack>

        <Button
          variant="contained"
          onClick={onApply}
          disabled={Boolean(bounds && (dateIssue || pointIssue))}
          sx={{
            borderRadius: CP_RADIUS.control,
            fontWeight: 600,
            px: CP_SPACE.component,
            width: { xs: "100%", sm: "fit-content" },
            ml: { xs: 0, sm: "auto" },
          }}
        >
          Показать
        </Button>
      </Stack>
    </Box>
  );
}
