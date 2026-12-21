import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import KeyboardArrowRightRoundedIcon from "@mui/icons-material/KeyboardArrowRightRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import {
  Box,
  ButtonBase,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { SmallFont } from "@/design-system/shared/ui";
import { SummarySectionIcon } from "@/design-system/shared/icons";
import {
  JacoButton,
  JacoCheckbox,
  JacoFieldSwitch,
  JacoIconButton,
  JacoSurface,
  JacoTextInput,
  uiColors,
  uiControl,
  uiRadii,
  uiStateColors,
  uiTableColors,
} from "@/design-system/shared/ui";
import StaffScheduleEditRulesModal from "../modals/StaffScheduleEditRulesModal";
import StaffScheduleColorLegendModal from "./StaffScheduleColorLegendModal";
import {
  ACTION_COLUMN_WIDTH,
  CONTROL_RADIUS,
  DAY_COLUMN_WIDTH,
  EMPLOYEE_COLUMN_WIDTH,
  POSITION_COLUMN_WIDTH,
  SELECTION_COLUMN_WIDTH,
  SUMMARY_COLUMN_WIDTH,
  getSummaryColumnWidth,
  getSummaryColumnsWidth,
} from "../staffScheduleConstants";
import {
  createStaffSchedulePolicy,
  formatEmployeeCount,
  getRowBaseColor,
  getScheduleRowFocusKey,
  formatDayAmount,
  formatFullAmount,
  getSamePersonTint,
  getSamePersonTitle,
  getSummaryCellValue,
  isNegativeBalanceValue,
  hasFastActionsAccess,
  toArray,
  getPositionName,
  formatDayHoursTitle,
} from "../staffScheduleHelpers";
import StaffScheduleMobileTableSection from "./StaffScheduleMobileTableSection";
import {
  getHolidayStripeSx,
  getTeamBonusHeaderActionSx,
  getTeamBonusStatusText,
  staffScheduleFinancialValueStyle,
  staffScheduleFinancialFocusSx,
} from "../staffSchedulePatterns";
import {
  canEditStaffScheduleBonus,
  canEditStaffScheduleFinanceValue,
} from "../staffScheduleAccess.mjs";
import { canUseStaffScheduleFastActionsPeriod } from "../staffSchedulePeriodRange.mjs";

const stickyBaseSx = {
  position: "sticky",
};

const tableCellDividerSx = {
  boxShadow: "inset -1px 0 0 #ECECEC, inset 0 -1px 0 #ECECEC",
  backgroundClip: "padding-box",
};

const stickyBoundarySx = {
  boxShadow:
    "inset -1px 0 0 #E2E8F0, inset 0 -1px 0 #ECECEC, 10px 0 14px -14px rgba(15, 23, 42, 0.45)",
};
const SALARY_HEADER_FONT_SIZE = "0.75rem";
const SALARY_HEADER_LINE_HEIGHT = 1.2;

function normalizeEmployeeSearch(value) {
  return String(value ?? "")
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function filterScheduleRowsByEmployee(rows, searchValue) {
  const normalizedSearch = normalizeEmployeeSearch(searchValue);

  if (!normalizedSearch) {
    return rows;
  }

  const result = [];
  let currentHeader = null;
  let isCurrentHeaderIncluded = false;

  rows.forEach((row) => {
    if (row?.row === "header") {
      currentHeader = row;
      isCurrentHeaderIncluded = false;
      return;
    }

    const employeeName = normalizeEmployeeSearch(
      row?.data?.user_name || row?.data?.fio || row?.data?.name,
    );

    if (!employeeName.includes(normalizedSearch)) {
      return;
    }

    if (currentHeader && !isCurrentHeaderIncluded) {
      result.push(currentHeader);
      isCurrentHeaderIncluded = true;
    }

    result.push(row);
  });

  return result;
}

function EmployeeSearchField({ value, onChange }) {
  return (
    <Box
      data-employee-search-field
      sx={{ width: { xs: "100%", md: 360 }, pt: { xs: 1, md: 1.5 } }}
    >
      <JacoTextInput
        type="search"
        label="Поиск по ФИО"
        placeholder="Введите имя сотрудника"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputAdornment={{
          startAdornment: <SearchRoundedIcon sx={{ fontSize: 20, color: uiColors.textMuted }} />,
        }}
        inputProps={{ "aria-label": "Поиск по ФИО" }}
      />
    </Box>
  );
}

const stickyCellSx = (width, left, zIndex, backgroundColor = "#ffffff") => ({
  ...stickyBaseSx,
  ...tableCellDividerSx,
  left,
  zIndex,
  width,
  minWidth: width,
  maxWidth: width,
  boxSizing: "border-box",
  backgroundColor,
  overflow: "hidden",
});

function ScheduleTableHeaderRow({
  days,
  summaryColumns,
  hasBulkSelection,
  showFastActions,
  isCalendarHidden,
  positionHeaderLeft,
  onOpenBulkFastActions,
  onOpenSummaryAction,
  canEditTeamBonus,
  blurFinancials,
  periodBonusState,
  stickyZIndex = 6,
}) {
  return (
    <TableRow sx={{ backgroundColor: "#ffffff" }}>
      {showFastActions ? (
        <TableCell
          sx={{
            ...stickyCellSx(SELECTION_COLUMN_WIDTH, 0, stickyZIndex),
            p: 0,
          }}
        >
          <Box
            sx={{
              width: "100%",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Box
              onClick={hasBulkSelection && showFastActions ? onOpenBulkFastActions : undefined}
              sx={{
                width: 24,
                height: 24,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `1px solid ${uiTableColors.bulkActionBorder}`,
                borderRadius: "4px",
                cursor: hasBulkSelection && showFastActions ? "pointer" : "default",
                pointerEvents: hasBulkSelection && showFastActions ? "auto" : "none",
                opacity: hasBulkSelection && showFastActions ? 1 : 0.3,
                backgroundColor:
                  hasBulkSelection && showFastActions
                    ? uiTableColors.bulkActionActive
                    : uiTableColors.bulkActionInactive,
              }}
            >
              <SwapHorizRoundedIcon
                sx={{
                  color: hasBulkSelection && showFastActions ? "#EE2737" : "#666666",
                  fontSize: 18,
                }}
              />
            </Box>
          </Box>
        </TableCell>
      ) : null}
      <TableCell
        sx={{
          ...stickyCellSx(
            EMPLOYEE_COLUMN_WIDTH,
            showFastActions ? SELECTION_COLUMN_WIDTH : 0,
            stickyZIndex,
          ),
          fontWeight: 500,
          whiteSpace: "nowrap",
        }}
      >
        Сотрудник
      </TableCell>
      <TableCell
        sx={{
          ...stickyCellSx(POSITION_COLUMN_WIDTH, positionHeaderLeft, stickyZIndex),
          fontWeight: 500,
          ...(showFastActions ? null : stickyBoundarySx),
        }}
      >
        Должность
      </TableCell>

      {showFastActions ? (
        <TableCell
          sx={{
            ...stickyCellSx(
              ACTION_COLUMN_WIDTH,
              positionHeaderLeft + POSITION_COLUMN_WIDTH,
              stickyZIndex,
            ),
            ...stickyBoundarySx,
            p: 0,
          }}
        />
      ) : null}

      {!isCalendarHidden
        ? days.map((day, index) => (
            <TableCell
              key={`${day?.date || index}-day-num`}
              align="center"
              sx={{
                ...tableCellDividerSx,
                minWidth: DAY_COLUMN_WIDTH,
                backgroundColor:
                  day?.day === "Пт" || day?.day === "Сб" || day?.day === "Вс"
                    ? uiTableColors.weekend
                    : "#ffffff",
                fontWeight: 500,
                color: "#666666",
                py: 1,
                px: 0.25,
              }}
            >
              <Stack spacing={0.25}>
                <Typography sx={{ fontSize: 12, lineHeight: 1 }}>{day?.day ?? ""}</Typography>
                <Typography sx={{ fontSize: 13, lineHeight: 1.1 }}>{day?.date ?? ""}</Typography>
              </Stack>
            </TableCell>
          ))
        : null}

      {summaryColumns.map((column) => {
        const canOpenTeamBonus =
          column.key === "dop_bonus" &&
          canEditTeamBonus &&
          !blurFinancials &&
          Boolean(onOpenSummaryAction);
        const label = (
          <SmallFont
            style={{
              display: "block",
              fontSize: SALARY_HEADER_FONT_SIZE,
              lineHeight: String(SALARY_HEADER_LINE_HEIGHT),
              fontWeight: 600,
              textAlign: "center",
            }}
            title={canOpenTeamBonus ? getTeamBonusStatusText(periodBonusState) : column.label}
          >
            {column.label}
          </SmallFont>
        );
        return (
          <TableCell
            key={`head-bottom-${column.key}`}
            data-salary-header-cell
            align="center"
            sx={{
              ...tableCellDividerSx,
              minWidth: getSummaryColumnWidth(column),
              fontWeight: 600,
              fontSize: SALARY_HEADER_FONT_SIZE,
              lineHeight: SALARY_HEADER_LINE_HEIGHT,
              whiteSpace: "normal",
              wordBreak: "normal",
              overflowWrap: "normal",
              hyphens: "none",
              verticalAlign: "middle",
              py: 0.75,
              px: 0.5,
            }}
          >
            {canOpenTeamBonus ? (
              <Box
                component="button"
                type="button"
                aria-label={`Изменить командный бонус за выбранный период. ${getTeamBonusStatusText(periodBonusState)}`}
                onClick={() => onOpenSummaryAction(null, "dop_bonus_toggle")}
                sx={getTeamBonusHeaderActionSx(periodBonusState)}
              >
                {label}
              </Box>
            ) : (
              label
            )}
          </TableCell>
        );
      })}
    </TableRow>
  );
}

function ScheduleTableColGroup({ dayCount, summaryColumns, showFastActions }) {
  return (
    <colgroup>
      {showFastActions ? <col style={{ width: SELECTION_COLUMN_WIDTH }} /> : null}
      <col style={{ width: EMPLOYEE_COLUMN_WIDTH }} />
      <col style={{ width: POSITION_COLUMN_WIDTH }} />
      {showFastActions ? <col style={{ width: ACTION_COLUMN_WIDTH }} /> : null}
      {Array.from({ length: dayCount }).map((_, index) => (
        <col
          key={`day-col-${index}`}
          style={{ width: DAY_COLUMN_WIDTH }}
        />
      ))}
      {summaryColumns.map((column) => (
        <col
          key={`summary-col-${column.key}`}
          style={{ width: getSummaryColumnWidth(column) }}
        />
      ))}
    </colgroup>
  );
}

function ScheduleRow({
  row,
  summaryColumns,
  onOpenDay,
  onOpenMonth,
  onOpenFastActions,
  onOpenSummaryAction,
  onChangeTeamBonusForUser,
  canOpenMonth,
  canOpenDayEdit,
  canEdit,
  selectedPart,
  periodBonusState,
  showFastActions,
  isCalendarHidden,
  useColors,
  selectedRowIds,
  onToggleRowSelection,
  focusedRowKey,
  onToggleRowFocus,
  blurFinancials,
}) {
  const [hoverMode, setHoverMode] = useState(null);
  const data = row?.data ?? {};
  const focusKey = getScheduleRowFocusKey(data);
  const isSelected = focusKey != null && selectedRowIds.includes(focusKey);
  const isFocused = focusKey != null && focusedRowKey === focusKey;
  const isFinancialBlurred = blurFinancials && !isFocused;
  const baseColors = useColors
    ? getRowBaseColor(data?.type, Boolean(row?.color))
    : { backgroundColor: "#ffffff", color: "#000000" };
  // Выбранная строка подсвечивается серым, но цвета дней и отметки сотрудника сохраняются.
  const rowSurfaceColor = isFocused
    ? uiTableColors.rowSelected
    : row?.color
      ? uiTableColors.rowMuted
      : uiColors.surface;
  const samePersonTint = getSamePersonTint(data);
  const employeeCellColor =
    hoverMode === "name"
      ? uiTableColors.nameHover
      : samePersonTint && baseColors.backgroundColor === "#ffffff"
        ? samePersonTint
        : isFocused && baseColors.backgroundColor === "#ffffff"
          ? uiTableColors.rowSelected
          : baseColors.backgroundColor;
  const canOpenDay = Boolean(onOpenDay) && canOpenDayEdit && String(data?.smena_id ?? "") !== "-1";
  const canUseFastActions =
    showFastActions && Boolean(onOpenFastActions) && String(data?.smena_id ?? "") !== "-1";
  const selectionColumnWidth = showFastActions ? SELECTION_COLUMN_WIDTH : 0;
  const positionStickyLeft = selectionColumnWidth + EMPLOYEE_COLUMN_WIDTH;

  return (
    <TableRow>
      {showFastActions ? (
        <TableCell
          padding="checkbox"
          className="checkBox"
          sx={{
            ...stickyCellSx(SELECTION_COLUMN_WIDTH, 0, 5, rowSurfaceColor),
            p: 0,
          }}
        >
          <Box sx={{ display: "flex", justifyContent: "center" }}>
            {String(data?.smena_id ?? "") !== "-1" ? (
              <JacoCheckbox
                checked={isSelected}
                onChange={() => onToggleRowSelection(focusKey)}
                disabled={!focusKey}
              />
            ) : null}
          </Box>
        </TableCell>
      ) : null}

      <TableCell
        sx={{
          ...stickyCellSx(EMPLOYEE_COLUMN_WIDTH, selectionColumnWidth, 5, employeeCellColor),
          color: baseColors.color,
          fontWeight: 500,
          py: 0.9,
          px: 1.5,
          cursor: canOpenMonth ? "pointer" : "default",
        }}
        title={getSamePersonTitle(data)}
        onMouseEnter={() => setHoverMode("name")}
        onMouseLeave={() => setHoverMode(null)}
        onClick={canOpenMonth ? () => onOpenMonth(data) : undefined}
        role={canOpenMonth ? "button" : undefined}
        tabIndex={canOpenMonth ? 0 : undefined}
        onKeyDown={
          canOpenMonth
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpenMonth(data);
                }
              }
            : undefined
        }
      >
        <Typography
          sx={{
            fontSize: 14,
            lineHeight: 1.25,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textDecoration: canOpenMonth ? "underline dotted" : "none",
            textUnderlineOffset: "3px",
          }}
          noWrap
        >
          {data?.user_name || "Без имени"}
        </Typography>
      </TableCell>

      <TableCell
        sx={{
          ...stickyCellSx(POSITION_COLUMN_WIDTH, positionStickyLeft, 5, rowSurfaceColor),
          ...(showFastActions ? null : stickyBoundarySx),
          p: 0,
        }}
      >
        <Typography
          component="button"
          type="button"
          disabled={!focusKey}
          aria-pressed={isFocused}
          onClick={() => onToggleRowFocus(focusKey)}
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            width: "100%",
            height: "100%",
            px: 1.5,
            py: 0.5,
            border: 0,
            background: "none",
            fontSize: 13,
            color: "#000000",
            lineHeight: 1.2,
            textAlign: "left",
            cursor: focusKey ? "pointer" : "default",
            textDecoration: focusKey ? "underline dotted" : "none",
            textUnderlineOffset: "3px",
            "&:focus-visible": {
              outline: `2px solid ${uiColors.primary}`,
              outlineOffset: -2,
            },
          }}
        >
          <Box
            component="span"
            title={getPositionName(data) || undefined}
            sx={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {getPositionName(data) || "—"}
          </Box>
        </Typography>
      </TableCell>

      {showFastActions ? (
        <TableCell
          align="center"
          sx={{
            ...stickyCellSx(
              ACTION_COLUMN_WIDTH,
              positionStickyLeft + POSITION_COLUMN_WIDTH,
              5,
              rowSurfaceColor,
            ),
            ...stickyBoundarySx,
            p: 0,
          }}
        >
          {canUseFastActions ? (
            <IconButton
              size="small"
              onClick={() => onOpenFastActions(data)}
              aria-label="Быстрые действия"
              sx={{
                width: 32,
                height: 32,
                border: "1px solid #D1D5DB",
                borderRadius: "6px",
                backgroundColor: "#FFFFFF",
                color: "#666666",
                "&:hover": { backgroundColor: "#F3F4F6" },
              }}
            >
              <SwapHorizRoundedIcon fontSize="small" />
            </IconButton>
          ) : null}
        </TableCell>
      ) : null}

      {!isCalendarHidden
        ? toArray(data?.dates).map((day, index) => {
            const info = day?.info ?? {};
            const isHoliday = Boolean(data?.holydays?.[day?.date]);
            const hasExplicitDayColor = useColors && Boolean(info?.color) && !row?.color;
            const baseBackground = hasExplicitDayColor ? info.color : rowSurfaceColor;
            const textColor = useColors
              ? row?.color
                ? "#000000"
                : info?.colorT || "#111827"
              : "#111827";

            return (
              <TableCell
                key={`${day?.date || index}-${data?.id || data?.user_name || index}`}
                align="center"
                sx={{
                  ...tableCellDividerSx,
                  minWidth: DAY_COLUMN_WIDTH,
                  px: 0.25,
                  py: 0.5,
                  fontSize: 11,
                  fontWeight: 500,
                  ...(isHoliday
                    ? getHolidayStripeSx(baseBackground, index, DAY_COLUMN_WIDTH)
                    : { backgroundColor: baseBackground }),
                  color: textColor,
                  cursor: canOpenDay ? "pointer" : "default",
                  transition: "filter 0.15s ease",
                  "&:hover": canOpenDay
                    ? {
                        filter: "brightness(0.95)",
                      }
                    : undefined,
                }}
                onClick={canOpenDay ? () => onOpenDay(data, day?.date) : undefined}
                title={formatDayHoursTitle(info?.hours)}
              >
                {info?.hours || ""}
              </TableCell>
            );
          })
        : null}

      {summaryColumns.map((column) =>
        (() => {
          const isValueBlurred = isFinancialBlurred && !column.public;
          const canEditFinancialValue = canEditStaffScheduleFinanceValue({
            columnKey: column.key,
            row: data,
            canEdit,
          });
          const canEditDirBonus =
            column.key === "my_bonus" &&
            canEditStaffScheduleBonus({ row: data, canEdit, selectedPart });
          const canEditDopBonus =
            column.key === "dop_bonus" &&
            canEdit("com_bonus") &&
            [1, 2].includes(Number(periodBonusState)) &&
            Number(data?.check_period) === 1 &&
            String(data?.smena_id ?? "") !== "-1";
          const isPremiumColumn = column.key === "test_all_price" && column.accessKey === "premia";
          const isClickable =
            !isFinancialBlurred &&
            Boolean(canEditDopBonus ? onChangeTeamBonusForUser : onOpenSummaryAction) &&
            (canEditFinancialValue || canEditDirBonus || canEditDopBonus);

          const handleClick = () => {
            if (canEditDopBonus) {
              onChangeTeamBonusForUser?.(data);
              return;
            }

            if (isClickable) {
              onOpenSummaryAction?.(data, column.key);
            }
          };

          return (
            <TableCell
              key={`${data?.id || data?.user_name}-${column.key}`}
              align="center"
              data-financial-column={column.key}
              data-financial-editable={isClickable ? "true" : undefined}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              aria-label={
                isClickable
                  ? `Изменить ${column.label} — ${data?.user_name || "Сотрудник"} · ${data?.full_app_name || data?.app_name || ""}`
                  : undefined
              }
              onClick={isClickable ? handleClick : undefined}
              onKeyDown={
                isClickable
                  ? (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleClick();
                      }
                    }
                  : undefined
              }
              sx={{
                ...tableCellDividerSx,
                minWidth: getSummaryColumnWidth(column),
                fontSize: 11.5,
                px: column.key === "worked_hours" ? 0.25 : 0.75,
                cursor: isClickable ? "pointer" : "default",
                backgroundColor: isFocused
                  ? rowSurfaceColor
                  : isPremiumColumn
                    ? uiColors.primary
                    : isFocused || !canEditDirBonus
                      ? rowSurfaceColor
                      : uiTableColors.rowHover,
                color: isPremiumColumn && !isFocused ? "#FFFFFF" : undefined,
                fontWeight: isPremiumColumn ? 700 : undefined,
                ...(isClickable ? staffScheduleFinancialFocusSx : null),
                "&:hover": isClickable
                  ? {
                      backgroundColor: isPremiumColumn
                        ? uiColors.primaryHover
                        : isFocused
                          ? rowSurfaceColor
                          : canEditDirBonus
                            ? "#DCDCDC"
                            : "#F7F7F7",
                    }
                  : undefined,
              }}
            >
              <Box
                component="span"
                data-financial-value
                aria-hidden={isValueBlurred}
                sx={{
                  display: "inline-block",
                  filter: isValueBlurred ? "blur(5px)" : undefined,
                  userSelect: isValueBlurred ? "none" : undefined,
                  pointerEvents: isValueBlurred ? "none" : undefined,
                  ...(isNegativeBalanceValue(column, getSummaryCellValue(column, data))
                    ? { color: "#D92D20", fontWeight: 600 }
                    : null),
                  ...(isClickable ? staffScheduleFinancialValueStyle : null),
                }}
              >
                {getSummaryCellValue(column, data)}
              </Box>
            </TableCell>
          );
        })(),
      )}
    </TableRow>
  );
}

function ShiftHeaderRow({
  shiftId,
  smenaId,
  label,
  employeeCount,
  stickyColumnCount,
  stickyWidth,
  middleColSpan,
  toggleColumnWidth = SUMMARY_COLUMN_WIDTH,
  collapsed,
  onToggle,
  onEdit,
  canEditSmena,
}) {
  const handleToggle = () => onToggle(shiftId);
  const headerBg = uiTableColors.shiftHeader;

  return (
    <TableRow>
      <TableCell
        colSpan={stickyColumnCount}
        onClick={handleToggle}
        sx={{
          ...stickyCellSx(stickyWidth, 0, 4, headerBg),
          ...stickyBoundarySx,
          backgroundColor: headerBg,
          color: "#4B5563",
          py: 0.75,
          px: 1,
          cursor: "pointer",
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: "center", minWidth: 0 }}
        >
          <Box
            component="span"
            onClick={(event) => {
              if (!canEditSmena || !smenaId) {
                return;
              }

              event.stopPropagation();
              onEdit(smenaId);
            }}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              flexShrink: 0,
              cursor: canEditSmena && smenaId ? "pointer" : "inherit",
            }}
          >
            <ScheduleRoundedIcon sx={{ fontSize: 20, color: "#3C3B3B" }} />
          </Box>
          <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.75, flex: 1, minWidth: 0 }}>
            <Typography
              sx={{ fontSize: 15, fontWeight: 500, minWidth: 0 }}
              noWrap
            >
              {label || "Смена"}
            </Typography>
            {Number.isInteger(employeeCount) ? (
              <Typography
                sx={{ fontSize: 13, color: uiColors.textMuted, flexShrink: 0 }}
                noWrap
              >
                {formatEmployeeCount(employeeCount)}
              </Typography>
            ) : null}
          </Box>
        </Stack>
      </TableCell>

      {middleColSpan > 0 ? (
        <TableCell
          colSpan={middleColSpan}
          onClick={handleToggle}
          sx={{
            ...tableCellDividerSx,
            backgroundColor: headerBg,
            py: 0.75,
            px: 0,
            cursor: "pointer",
          }}
        />
      ) : null}

      <TableCell
        align="center"
        sx={{
          ...tableCellDividerSx,
          position: "sticky",
          right: 0,
          textAlign: "right",
          zIndex: 4,
          backgroundColor: headerBg,
          py: 0.75,
          px: 0.5,
          minWidth: toggleColumnWidth,
          width: toggleColumnWidth,
        }}
      >
        <IconButton
          size="small"
          onClick={handleToggle}
          aria-label={collapsed ? "Развернуть смену" : "Свернуть смену"}
          sx={{
            width: 32,
            height: 32,
            border: "none",
            borderRadius: "8px",
            backgroundColor: "#FFFFFF",
          }}
        >
          {collapsed ? <KeyboardArrowRightRoundedIcon /> : <KeyboardArrowDownRoundedIcon />}
        </IconButton>
      </TableCell>
    </TableRow>
  );
}

function SummaryMetricRow({
  label,
  values,
  summaryColumns,
  stickyColumnCount,
  labelWidth,
  compactValues = false,
  fillColor = "#ffffff",
  textColor = "#5E5E5E",
  getValue,
  getTitle,
  getSummaryValue,
  onSummaryCellClick,
  blurValues = false,
}) {
  return (
    <TableRow>
      <TableCell
        colSpan={stickyColumnCount}
        sx={{
          ...tableCellDividerSx,
          minWidth: labelWidth,
          fontSize: 16,
          lineHeight: 1.3,
          color: "#000000",
          py: 1.25,
          px: 1.25,
          whiteSpace: "normal",
        }}
      >
        {label}
      </TableCell>

      {values.map((item, index) => (
        <TableCell
          key={`${label}-${index}`}
          align="center"
          title={!blurValues && getTitle ? getTitle(item) || undefined : undefined}
          className="min_block"
          sx={{
            ...tableCellDividerSx,
            minWidth: DAY_COLUMN_WIDTH,
            px: 0.25,
            py: 0.75,
            backgroundColor: fillColor,
            color: "#000000",
            fontSize: compactValues ? 15 : 13,
            fontWeight: compactValues ? 700 : 600,
            whiteSpace: compactValues ? "nowrap" : undefined,
            letterSpacing: compactValues ? "-0.2px" : undefined,
          }}
        >
          <Box
            component="div"
            aria-hidden={blurValues}
            sx={{
              display: "inline-block",
              filter: blurValues ? "blur(5px)" : undefined,
              userSelect: blurValues ? "none" : undefined,
            }}
          >
            {getValue ? getValue(item) : ""}
          </Box>
        </TableCell>
      ))}

      {summaryColumns.map((column) => (
        <TableCell
          key={`${label}-${column.key}`}
          align="center"
          onClick={!blurValues && onSummaryCellClick ? () => onSummaryCellClick(column) : undefined}
          sx={{
            ...tableCellDividerSx,
            minWidth: getSummaryColumnWidth(column),
            px: 0.5,
            fontSize: compactValues ? 15 : 13,
            color: "#000000",
            fontWeight: compactValues ? 700 : 600,
            whiteSpace: compactValues ? "nowrap" : undefined,
            cursor: !blurValues && onSummaryCellClick ? "pointer" : "default",
            "&:hover":
              !blurValues && onSummaryCellClick
                ? {
                    backgroundColor: "#F7F7F7",
                  }
                : undefined,
          }}
        >
          <Box
            component="div"
            aria-hidden={blurValues}
            sx={{
              display: "inline-block",
              filter: blurValues ? "blur(5px)" : undefined,
              userSelect: blurValues ? "none" : undefined,
            }}
          >
            {getSummaryValue ? getSummaryValue(column) : ""}
          </Box>
        </TableCell>
      ))}
    </TableRow>
  );
}

/** Полоса прокрутки, видимая всегда (в том числе при скрытых системных полосах macOS). */
const VISIBLE_SCROLLBAR_SX = {
  overflowX: "scroll",
  overflowY: "hidden",
  backgroundColor: "#FFFFFF",
  // scrollbar-color отключает ::-webkit-scrollbar в Chromium, поэтому только для остальных браузеров.
  "@supports not selector(::-webkit-scrollbar)": {
    scrollbarWidth: "auto",
    scrollbarColor: "#B8B8B8 #F3F3F3",
  },
  "&::-webkit-scrollbar": { height: 12 },
  "&::-webkit-scrollbar-track": { backgroundColor: "#F3F3F3" },
  "&::-webkit-scrollbar-thumb": {
    backgroundColor: "#B8B8B8",
    borderRadius: 6,
    border: "2px solid #F3F3F3",
  },
  "&::-webkit-scrollbar-thumb:hover": { backgroundColor: "#8F8F8F" },
};

export default function StaffScheduleTableSection({
  pointId,
  monthId,
  period,
  rows,
  shownShiftCount,
  summaryColumns,
  access,
  graphKind,
  periodBonusState,
  selectedPart,
  onOpenDay,
  onOpenMonth,
  onOpenFastActions,
  onOpenSummaryAction,
  onChangeTeamBonusForUser,
  onOpenBulkFastActions,
  onOpenSelectedFastActions,
  onOpenCreateSmena,
  onOpenEditSmena,
  selectedRowIds,
  onToggleRowSelection,
  onClearRowSelection,
  collapsedShiftIds,
  onToggleShiftCollapse,
  isCalendarHidden,
  onCalendarVisibilityChange,
  colorMode,
  onColorModeChange,
  isMobile = false,
  isGraphLoading = false,
}) {
  const [isColorLegendOpen, setIsColorLegendOpen] = useState(false);
  const [isEditRulesOpen, setIsEditRulesOpen] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [focusedRowKey, setFocusedRowKey] = useState(null);
  const [blurFinancials, setBlurFinancials] = useState(false);
  const [stickyHeader, setStickyHeader] = useState({
    visible: false,
    left: 0,
    top: 0,
    width: 0,
  });
  const tableRef = useRef(null);
  const tableHeadRef = useRef(null);
  const tableContainerRef = useRef(null);
  const topScrollContainerRef = useRef(null);
  const bottomScrollContainerRef = useRef(null);
  const stickyHeaderContainerRef = useRef(null);
  const lastSyncedScrollLeftRef = useRef(0);
  const stickyTopRef = useRef(0);
  const stickyHeaderSyncRafRef = useRef(null);
  const scrollSyncRafRef = useRef(null);
  const pendingScrollSyncRef = useRef(null);
  const days = toArray(period?.meta?.days);
  const allRows = toArray(rows);
  const normalizedEmployeeSearch = normalizeEmployeeSearch(employeeSearch);
  const visibleRows = useMemo(
    () => filterScheduleRowsByEmployee(allRows, normalizedEmployeeSearch),
    [allRows, normalizedEmployeeSearch],
  );
  useEffect(() => {
    setFocusedRowKey(null);
  }, [pointId, period?.id, period?.rows]);
  const handleToggleRowFocus = useCallback((rowKey) => {
    setFocusedRowKey((current) => (current === rowKey ? null : rowKey));
  }, []);
  const filteredShiftCount = normalizedEmployeeSearch
    ? visibleRows.filter((row) => row?.row === "header").length
    : shownShiftCount;
  const { canView, canEdit, canShowFooterStats, canOpenMonthCard, canOpenDayCard, canManageSmena } =
    useMemo(() => createStaffSchedulePolicy(access), [access]);
  const renderedDayCount = isCalendarHidden ? 0 : days.length;
  const showFastActions =
    hasFastActionsAccess(access) && canUseStaffScheduleFastActionsPeriod(monthId, selectedPart);
  const selectionColumnWidth = showFastActions ? SELECTION_COLUMN_WIDTH : 0;
  const stickyColumnCount = 2 + (showFastActions ? 2 : 0);
  const colSpan = stickyColumnCount + renderedDayCount + summaryColumns.length;
  const shiftHeaderMiddleColSpan = Math.max(colSpan - stickyColumnCount - 1, 0);
  const canShowRolls = canView("rolls");
  const canShowPizza = canView("pizza");
  const canShowSlowOrders = canView("over_40_min");
  const canShowTotals = canView("sums_all");
  const canShowPeriodSum = canView("bonus_of_day");
  const canOpenMonth = canOpenMonthCard;
  const canOpenDayEdit = canOpenDayCard;
  const canEditSmena = canManageSmena;
  const canCreateSmena = canManageSmena;
  const canEditTeamBonus = canEdit("com_bonus") && canView("salary_all");
  const hasBulkSelection = showFastActions && selectedRowIds.length > 0;
  const useColors = colorMode !== "plain";
  const positionHeaderLeft = selectionColumnWidth + EMPLOYEE_COLUMN_WIDTH;
  const summaryLabelWidth =
    selectionColumnWidth +
    EMPLOYEE_COLUMN_WIDTH +
    POSITION_COLUMN_WIDTH +
    (showFastActions ? ACTION_COLUMN_WIDTH : 0);
  // Таблица появляется после загрузки графика; подписки на прокрутку зависят от её контейнеров.
  const isTableRendered = !isMobile && (isGraphLoading || days.length > 0 || allRows.length > 0);
  const tableWidth =
    selectionColumnWidth +
    EMPLOYEE_COLUMN_WIDTH +
    POSITION_COLUMN_WIDTH +
    (showFastActions ? ACTION_COLUMN_WIDTH : 0) +
    renderedDayCount * DAY_COLUMN_WIDTH +
    getSummaryColumnsWidth(summaryColumns);
  const toolbarControlMinWidth = { xs: "100%", md: 240 };
  const bonusDayValues = toArray(period?.meta?.bonus);
  const slowOrderValues = toArray(period?.meta?.order_stat);
  const summaryTotals = period?.meta?.other_summ ?? {};
  const totalsSummaryKeyMap = {
    dop_bonus: "sum_dop_bonus_price",
    h_price: "sum_h_price",
    err_price: "sum_err_price",
    my_bonus: "sum_bonus_price",
    total_sum: "sum_to_given_price",
    given: "sum_given_price",
  };
  const periodBonusSummaryKeyMap = {
    my_bonus: "sum_bonus_price",
  };
  const hasSummaryRows =
    canShowFooterStats &&
    ((canShowPeriodSum && bonusDayValues.length > 0) ||
      canShowTotals ||
      (!isCalendarHidden && canShowRolls) ||
      (!isCalendarHidden && canShowPizza) ||
      (!isCalendarHidden && canShowSlowOrders));

  const scheduleScrollPosition = useCallback((source, targets) => {
    if (!source) {
      return;
    }

    pendingScrollSyncRef.current = { source, targets };

    if (scrollSyncRafRef.current) {
      return;
    }

    scrollSyncRafRef.current = requestAnimationFrame(() => {
      scrollSyncRafRef.current = null;
      const pending = pendingScrollSyncRef.current;
      pendingScrollSyncRef.current = null;

      if (!pending) {
        return;
      }

      const scrollLeft = pending.source.scrollLeft;
      lastSyncedScrollLeftRef.current = scrollLeft;
      pending.targets.forEach((target) => {
        if (target && target !== pending.source && Math.abs(target.scrollLeft - scrollLeft) >= 1) {
          target.scrollLeft = scrollLeft;
        }
      });
    });
  }, []);

  const refreshStickyTop = useCallback(() => {
    const appToolbar = document.querySelector(".MuiAppBar-root .MuiToolbar-root");
    const appBar = document.querySelector(".MuiAppBar-root");

    stickyTopRef.current = Math.round(
      appToolbar?.getBoundingClientRect().height || appBar?.getBoundingClientRect().height || 0,
    );
  }, []);

  const syncStickyHeaderPosition = useCallback(() => {
    const currentTable = tableRef.current;
    const currentHead = tableHeadRef.current;
    const currentContainer = tableContainerRef.current;

    if (!currentTable || !currentHead || !currentContainer) {
      return;
    }

    const stickyTop = stickyTopRef.current;
    const tableRect = currentTable.getBoundingClientRect();
    const headRect = currentHead.getBoundingClientRect();
    const containerRect = currentContainer.getBoundingClientRect();
    const shouldShow = headRect.top <= stickyTop && tableRect.bottom > stickyTop + headRect.height;

    setStickyHeader((prev) => {
      const nextState = {
        visible: shouldShow,
        left: Math.round(containerRect.left),
        top: stickyTop,
        width: Math.round(containerRect.width),
      };

      return prev.visible === nextState.visible &&
        prev.left === nextState.left &&
        prev.top === nextState.top &&
        prev.width === nextState.width
        ? prev
        : nextState;
    });

    scheduleScrollPosition(currentContainer, [
      stickyHeaderContainerRef.current,
      topScrollContainerRef.current,
      bottomScrollContainerRef.current,
    ]);
  }, [scheduleScrollPosition]);

  const scheduleStickyHeaderPosition = useCallback(() => {
    if (stickyHeaderSyncRafRef.current) {
      return;
    }

    stickyHeaderSyncRafRef.current = requestAnimationFrame(() => {
      stickyHeaderSyncRafRef.current = null;
      syncStickyHeaderPosition();
    });
  }, [syncStickyHeaderPosition]);

  useEffect(() => {
    refreshStickyTop();
    scheduleStickyHeaderPosition();

    const handleWindowChange = () => {
      scheduleStickyHeaderPosition();
    };
    const handleResize = () => {
      refreshStickyTop();
      scheduleStickyHeaderPosition();
    };
    // Отличает прокрутку пользователем от эха нашей записи; последнее положение не теряется.
    const followScroll = (source, targets) => {
      if (source && Math.abs(source.scrollLeft - lastSyncedScrollLeftRef.current) >= 1) {
        scheduleScrollPosition(source, targets);
      }
    };
    const handleTableScroll = () => {
      followScroll(tableContainerRef.current, [
        stickyHeaderContainerRef.current,
        topScrollContainerRef.current,
        bottomScrollContainerRef.current,
      ]);
    };
    const handleStickyHeaderScroll = () => {
      followScroll(stickyHeaderContainerRef.current, [
        tableContainerRef.current,
        topScrollContainerRef.current,
        bottomScrollContainerRef.current,
      ]);
    };
    const handleTopScroll = () => {
      followScroll(topScrollContainerRef.current, [
        tableContainerRef.current,
        stickyHeaderContainerRef.current,
        bottomScrollContainerRef.current,
      ]);
    };
    const handleBottomScroll = () => {
      followScroll(bottomScrollContainerRef.current, [
        tableContainerRef.current,
        stickyHeaderContainerRef.current,
        topScrollContainerRef.current,
      ]);
    };
    const currentContainer = tableContainerRef.current;
    const currentTopScrollContainer = topScrollContainerRef.current;
    const currentBottomScrollContainer = bottomScrollContainerRef.current;
    const currentStickyHeaderContainer = stickyHeaderContainerRef.current;

    window.addEventListener("scroll", handleWindowChange, { passive: true });
    window.addEventListener("resize", handleResize);
    currentContainer?.addEventListener("scroll", handleTableScroll, { passive: true });
    currentTopScrollContainer?.addEventListener("scroll", handleTopScroll, { passive: true });
    currentBottomScrollContainer?.addEventListener("scroll", handleBottomScroll, { passive: true });
    currentStickyHeaderContainer?.addEventListener("scroll", handleStickyHeaderScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", handleWindowChange);
      window.removeEventListener("resize", handleResize);
      currentContainer?.removeEventListener("scroll", handleTableScroll);
      currentTopScrollContainer?.removeEventListener("scroll", handleTopScroll);
      currentBottomScrollContainer?.removeEventListener("scroll", handleBottomScroll);
      currentStickyHeaderContainer?.removeEventListener("scroll", handleStickyHeaderScroll);
    };
  }, [
    isTableRendered,
    refreshStickyTop,
    scheduleScrollPosition,
    scheduleStickyHeaderPosition,
    stickyHeader.visible,
  ]);

  useEffect(() => {
    refreshStickyTop();
    scheduleStickyHeaderPosition();
  }, [
    collapsedShiftIds,
    days.length,
    hasBulkSelection,
    isCalendarHidden,
    rows,
    showFastActions,
    summaryColumns,
    refreshStickyTop,
    scheduleStickyHeaderPosition,
  ]);

  useEffect(
    () => () => {
      if (stickyHeaderSyncRafRef.current) {
        cancelAnimationFrame(stickyHeaderSyncRafRef.current);
      }

      if (scrollSyncRafRef.current) {
        cancelAnimationFrame(scrollSyncRafRef.current);
      }
    },
    [],
  );

  if (!isGraphLoading && !days.length && !allRows.length) {
    return (
      <Box
        sx={{
          border: "1px solid #E5E5E5",
          borderRadius: uiRadii.lg,
          p: 4,
          textAlign: "center",
          color: "text.secondary",
        }}
      >
        Нет данных за выбранный период
      </Box>
    );
  }

  if (isMobile) {
    return (
      <Stack spacing={1.5}>
        <EmployeeSearchField
          value={employeeSearch}
          onChange={setEmployeeSearch}
        />
        <JacoFieldSwitch
          label="Скрыть финансовые показатели"
          checked={blurFinancials}
          onChange={(_, checked) => setBlurFinancials(checked)}
        />
        <StaffScheduleMobileTableSection
          shownShiftCount={filteredShiftCount}
          rows={visibleRows}
          days={days}
          collapsedShiftIds={collapsedShiftIds}
          onToggleShiftCollapse={onToggleShiftCollapse}
          canEditSmena={canEditSmena}
          onOpenEditSmena={onOpenEditSmena}
          isCalendarHidden={isCalendarHidden}
          showFastActions={showFastActions}
          hasBulkSelection={hasBulkSelection}
          onOpenBulkFastActions={onOpenBulkFastActions}
          onOpenSelectedFastActions={onOpenSelectedFastActions}
          useColors={useColors}
          selectedRowIds={selectedRowIds}
          onToggleRowSelection={onToggleRowSelection}
          focusedRowKey={focusedRowKey}
          onToggleRowFocus={handleToggleRowFocus}
          blurFinancials={blurFinancials}
          onClearRowSelection={onClearRowSelection}
          onOpenMonth={onOpenMonth}
          onOpenDay={onOpenDay}
          canOpenMonth={canOpenMonth}
          canOpenDayEdit={canOpenDayEdit}
          hasSummaryRows={hasSummaryRows}
          onOpenSummaryAction={onOpenSummaryAction}
          summaryColumns={summaryColumns}
          summaryTotals={summaryTotals}
          totalsSummaryKeyMap={totalsSummaryKeyMap}
          periodBonusSummaryKeyMap={periodBonusSummaryKeyMap}
          canEditTeamBonus={canEditTeamBonus}
          canEdit={canEdit}
          selectedPart={selectedPart}
          onChangeTeamBonusForUser={onChangeTeamBonusForUser}
          periodBonusState={periodBonusState}
          canShowPeriodSum={canShowPeriodSum}
          bonusDayValues={bonusDayValues}
          canShowTotals={canShowTotals}
          canShowRolls={canShowRolls}
          canShowPizza={canShowPizza}
          canShowSlowOrders={canShowSlowOrders}
          slowOrderValues={slowOrderValues}
          isEmployeeSearchActive={Boolean(normalizedEmployeeSearch)}
        />
      </Stack>
    );
  }

  return (
    <Stack spacing={1.5}>
      <EmployeeSearchField
        value={employeeSearch}
        onChange={setEmployeeSearch}
      />
      <JacoSurface
        sx={{
          borderRadius: uiRadii.lg,
          // clip обрезает углы, но не мешает закреплённой снизу полосе прокрутки, в отличие от hidden.
          overflow: "clip",
          border: "none",
        }}
      >
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          sx={{
            justifyContent: "space-between",
            alignItems: { xs: "stretch", md: "flex-start" },
            p: 2,
            pb: 1.5,
          }}
        >
          <Stack spacing={0.5}>
            <Typography sx={{ fontSize: 14, fontWeight: 500, textTransform: "uppercase" }}>
              График смен
            </Typography>
            <Typography sx={{ fontSize: 14, color: "#666666" }}>
              Показано • {filteredShiftCount} смен
            </Typography>
          </Stack>

          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={1}
            useFlexGap
            sx={{
              flexWrap: { md: "wrap" },
              justifyContent: { md: "flex-end" },
              alignItems: { xs: "stretch", md: "center" },
              width: { xs: "100%", md: "auto" },
            }}
          >
            {canCreateSmena ? (
              <Box sx={{ minWidth: toolbarControlMinWidth }}>
                <JacoButton
                  fullWidth
                  tone="secondary"
                  onClick={onOpenCreateSmena}
                  sx={{
                    borderRadius: uiRadii.md,
                    color: uiColors.textMuted,
                    "&.MuiButton-root": {
                      fontSize: 16,
                      lineHeight: 1.25,
                      fontWeight: 500,
                    },
                  }}
                >
                  Новая смена
                </JacoButton>
              </Box>
            ) : null}

            <Box sx={{ minWidth: toolbarControlMinWidth }}>
              <JacoFieldSwitch
                label="Календарь"
                checked={!isCalendarHidden}
                onChange={onCalendarVisibilityChange}
              />
            </Box>

            <Box sx={{ minWidth: toolbarControlMinWidth }}>
              <JacoFieldSwitch
                label="Цветовые обозначения"
                checked={useColors}
                onChange={onColorModeChange}
                labelAction={
                  <JacoIconButton
                    aria-label="Показать цветовые обозначения"
                    onClick={() => setIsColorLegendOpen(true)}
                    sx={{
                      width: 24,
                      height: 24,
                      borderRadius: uiRadii.full,
                      border: "none",
                      backgroundColor: "transparent",
                      color: "#666666",
                      "&:hover": { backgroundColor: "#F2F2F2" },
                    }}
                  >
                    <HelpOutlineRoundedIcon sx={{ fontSize: 18 }} />
                  </JacoIconButton>
                }
              />
            </Box>

            <Box sx={{ minWidth: toolbarControlMinWidth }}>
              <ButtonBase
                onClick={() => setIsEditRulesOpen(true)}
                aria-label="Сроки редактирования"
                sx={{
                  boxSizing: "border-box",
                  width: "100%",
                  minHeight: uiControl.height,
                  borderRadius: uiRadii.md,
                  border: `1px solid ${uiColors.border}`,
                  backgroundColor: uiColors.surface,
                  px: 2,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1.5,
                  textAlign: "left",
                  transition: "background-color 0.15s ease",
                  "&:hover": { backgroundColor: uiStateColors.hover },
                  "&.Mui-focusVisible": {
                    outline: `2px solid ${uiColors.primary}`,
                    outlineOffset: 1,
                  },
                }}
              >
                <Typography
                  component="span"
                  sx={{ fontSize: 14, lineHeight: 1.25, fontWeight: 500, color: "#666666" }}
                >
                  Сроки редактирования
                </Typography>
                <HelpOutlineRoundedIcon sx={{ fontSize: 18, color: "#666666", flexShrink: 0 }} />
              </ButtonBase>
            </Box>

            <Box sx={{ minWidth: toolbarControlMinWidth }}>
              <JacoFieldSwitch
                label="Скрыть финансовые показатели"
                checked={blurFinancials}
                onChange={(_, checked) => setBlurFinancials(checked)}
              />
            </Box>
          </Stack>
        </Stack>

        {stickyHeader.visible ? (
          <Box
            sx={{
              position: "fixed",
              left: stickyHeader.left,
              top: stickyHeader.top,
              width: stickyHeader.width,
              zIndex: 1200,
              boxShadow: "0 6px 18px rgba(15, 23, 42, 0.12)",
              borderTop: "1px solid #ECECEC",
              borderBottom: "1px solid #ECECEC",
              backgroundColor: "#FFFFFF",
            }}
          >
            <TableContainer
              ref={stickyHeaderContainerRef}
              aria-label="Горизонтальная прокрутка графика"
              sx={VISIBLE_SCROLLBAR_SX}
            >
              <Table
                size="small"
                sx={{
                  width: tableWidth,
                  minWidth: tableWidth,
                  tableLayout: "fixed",
                  borderCollapse: "separate",
                  borderSpacing: 0,
                  "& .MuiTableCell-root": {
                    borderColor: "#EDEDED",
                  },
                }}
              >
                <ScheduleTableColGroup
                  dayCount={renderedDayCount}
                  summaryColumns={summaryColumns}
                  showFastActions={showFastActions}
                />
                <TableHead>
                  <ScheduleTableHeaderRow
                    days={days}
                    summaryColumns={summaryColumns}
                    hasBulkSelection={hasBulkSelection}
                    showFastActions={showFastActions}
                    isCalendarHidden={isCalendarHidden}
                    positionHeaderLeft={positionHeaderLeft}
                    periodBonusState={periodBonusState}
                    onOpenBulkFastActions={onOpenBulkFastActions}
                    onOpenSummaryAction={onOpenSummaryAction}
                    canEditTeamBonus={canEditTeamBonus}
                    blurFinancials={blurFinancials}
                    stickyZIndex={8}
                  />
                </TableHead>
              </Table>
            </TableContainer>
          </Box>
        ) : null}

        <Box
          ref={topScrollContainerRef}
          aria-label="Горизонтальная прокрутка графика"
          sx={{
            ...VISIBLE_SCROLLBAR_SX,
            display: { xs: "none", md: "block" },
            border: "1px solid #ECECEC",
            borderBottom: 0,
            borderRadius: `${CONTROL_RADIUS} ${CONTROL_RADIUS} 0 0`,
          }}
        >
          <Box sx={{ width: tableWidth, height: "1px" }} />
        </Box>

        <TableContainer
          ref={tableContainerRef}
          sx={{
            overflowX: "auto",
            WebkitOverflowScrolling: "touch",
            border: "1px solid #ECECEC",
            borderRadius: { xs: CONTROL_RADIUS, md: 0 },
            scrollbarWidth: { md: "none" },
            "&::-webkit-scrollbar": { display: { md: "none" } },
          }}
        >
          <Table
            ref={tableRef}
            size="small"
            sx={{
              width: tableWidth,
              minWidth: tableWidth,
              tableLayout: "fixed",
              borderCollapse: "separate",
              borderSpacing: 0,
              "& .MuiTableCell-root": {
                borderColor: "#EDEDED",
              },
            }}
          >
            <ScheduleTableColGroup
              dayCount={renderedDayCount}
              summaryColumns={summaryColumns}
              showFastActions={showFastActions}
            />
            <TableHead ref={tableHeadRef}>
              <ScheduleTableHeaderRow
                days={days}
                summaryColumns={summaryColumns}
                hasBulkSelection={hasBulkSelection}
                showFastActions={showFastActions}
                isCalendarHidden={isCalendarHidden}
                positionHeaderLeft={positionHeaderLeft}
                periodBonusState={periodBonusState}
                onOpenBulkFastActions={onOpenBulkFastActions}
                onOpenSummaryAction={onOpenSummaryAction}
                canEditTeamBonus={canEditTeamBonus}
                blurFinancials={blurFinancials}
              />
            </TableHead>

            <TableBody>
              {normalizedEmployeeSearch && !visibleRows.length ? (
                <TableRow>
                  <TableCell
                    colSpan={colSpan}
                    sx={{ py: 3, textAlign: "center", color: uiColors.textMuted }}
                  >
                    Сотрудники не найдены
                  </TableCell>
                </TableRow>
              ) : null}

              {visibleRows.map((row, index) => {
                if (row?.row === "header") {
                  const shiftId = row?.__shiftId || `shift-${index}`;

                  return (
                    <Fragment key={`shift-${index}`}>
                      <ShiftHeaderRow
                        shiftId={shiftId}
                        smenaId={row?.__smenaId || row?.smena_id}
                        label={row?.data}
                        employeeCount={row?.__employeeCount}
                        stickyColumnCount={stickyColumnCount}
                        stickyWidth={summaryLabelWidth}
                        middleColSpan={shiftHeaderMiddleColSpan}
                        toggleColumnWidth={getSummaryColumnWidth(summaryColumns.at(-1))}
                        collapsed={collapsedShiftIds.includes(shiftId)}
                        onToggle={onToggleShiftCollapse}
                        onEdit={onOpenEditSmena}
                        canEditSmena={canEditSmena}
                      />
                    </Fragment>
                  );
                }

                return (
                  <ScheduleRow
                    key={`row-${getScheduleRowFocusKey(row?.data) ?? index}`}
                    row={row}
                    summaryColumns={summaryColumns}
                    onOpenDay={onOpenDay}
                    onOpenMonth={onOpenMonth}
                    onOpenFastActions={onOpenFastActions}
                    onOpenSummaryAction={onOpenSummaryAction}
                    onChangeTeamBonusForUser={onChangeTeamBonusForUser}
                    canOpenMonth={canOpenMonth}
                    canOpenDayEdit={canOpenDayEdit}
                    canEdit={canEdit}
                    selectedPart={selectedPart}
                    periodBonusState={periodBonusState}
                    showFastActions={showFastActions}
                    isCalendarHidden={isCalendarHidden}
                    useColors={useColors}
                    selectedRowIds={selectedRowIds}
                    onToggleRowSelection={onToggleRowSelection}
                    focusedRowKey={focusedRowKey}
                    onToggleRowFocus={handleToggleRowFocus}
                    blurFinancials={blurFinancials}
                  />
                );
              })}

              {hasSummaryRows ? (
                <TableRow>
                  <TableCell
                    colSpan={colSpan}
                    sx={{
                      backgroundColor: uiTableColors.shiftHeader,
                      height: 44,
                      py: 0.75,
                      px: 1,
                      borderTop: "1px solid #EDEDED",
                      color: "#4B5563",
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: "center", justifyContent: "space-between" }}
                    >
                      <Stack
                        direction="row"
                        spacing={0.75}
                        sx={{ alignItems: "center" }}
                      >
                        <SummarySectionIcon sx={{ fontSize: 20, color: "#3C3B3B" }} />
                        <Typography sx={{ fontSize: 15, fontWeight: 500, lineHeight: 1.2 }}>
                          Сводные данные
                        </Typography>
                      </Stack>

                    </Stack>
                  </TableCell>
                </TableRow>
              ) : null}

              {canShowTotals || (!isCalendarHidden && canShowPeriodSum && bonusDayValues.length) ? (
                <SummaryMetricRow
                  label="Сумма за период, ₽"
                  values={!isCalendarHidden ? bonusDayValues : []}
                  summaryColumns={summaryColumns}
                  stickyColumnCount={stickyColumnCount}
                  labelWidth={summaryLabelWidth}
                  compactValues
                  fillColor="#9BDD7C"
                  textColor="#5E5E5E"
                  blurValues={blurFinancials}
                  getValue={(item) => formatDayAmount(item?.res)}
                  getTitle={(item) => formatFullAmount(item?.res)}
                  getSummaryValue={(column) => {
                    if (column.key === "dop_bonus" && canEditTeamBonus) {
                      if (!periodBonusState) {
                        return "+ / -";
                      }

                      return Number(periodBonusState) === 1 ? "+" : "−";
                    }

                    const summaryKey = totalsSummaryKeyMap[column.key];
                    if (summaryKey) {
                      return summaryTotals?.[summaryKey] ?? "";
                    }

                    const periodBonusKey = periodBonusSummaryKeyMap[column.key];
                    return periodBonusKey ? (summaryTotals?.[periodBonusKey] ?? "") : "";
                  }}
                  onSummaryCellClick={
                    canEditTeamBonus
                      ? (column) => {
                          if (column.key === "dop_bonus") {
                            onOpenSummaryAction?.(null, "dop_bonus_toggle");
                          }
                        }
                      : undefined
                  }
                />
              ) : null}

              {!isCalendarHidden && canShowRolls ? (
                <SummaryMetricRow
                  label="Роллы"
                  values={bonusDayValues}
                  summaryColumns={summaryColumns}
                  stickyColumnCount={stickyColumnCount}
                  labelWidth={summaryLabelWidth}
                  getValue={(item) => item?.count_rolls ?? ""}
                />
              ) : null}

              {!isCalendarHidden && canShowPizza ? (
                <SummaryMetricRow
                  label="Пицца"
                  values={bonusDayValues}
                  summaryColumns={summaryColumns}
                  stickyColumnCount={stickyColumnCount}
                  labelWidth={summaryLabelWidth}
                  getValue={(item) => item?.count_pizza ?? ""}
                />
              ) : null}

              {!isCalendarHidden && canShowSlowOrders ? (
                <SummaryMetricRow
                  label="Заказы готовились более 40 минут"
                  values={slowOrderValues}
                  summaryColumns={summaryColumns}
                  stickyColumnCount={stickyColumnCount}
                  labelWidth={summaryLabelWidth}
                  getValue={(item) => item?.count_false ?? ""}
                />
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>

        <Box
          ref={bottomScrollContainerRef}
          aria-label="Горизонтальная прокрутка графика"
          sx={{
            ...VISIBLE_SCROLLBAR_SX,
            display: { xs: "none", md: "block" },
            position: "sticky",
            bottom: 0,
            zIndex: 6,
            border: "1px solid #ECECEC",
            borderTop: 0,
            borderRadius: `0 0 ${CONTROL_RADIUS} ${CONTROL_RADIUS}`,
            boxShadow: "0 -4px 10px rgba(15, 23, 42, 0.06)",
          }}
        >
          <Box sx={{ width: tableWidth, height: "1px" }} />
        </Box>

        <StaffScheduleColorLegendModal
          open={isColorLegendOpen}
          onClose={() => setIsColorLegendOpen(false)}
        />
        <StaffScheduleEditRulesModal
          open={isEditRulesOpen}
          onClose={() => setIsEditRulesOpen(false)}
        />
      </JacoSurface>
    </Stack>
  );
}
