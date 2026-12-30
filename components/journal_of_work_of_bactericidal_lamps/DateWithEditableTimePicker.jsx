"use client";

import dayjs from "dayjs";
import { useCallback, useMemo, useReducer, useRef } from "react";
import { Box, Button, DialogActions } from "@mui/material";
import { TimePicker } from "@mui/x-date-pickers";
import {
  usePickerActionsContext,
  usePickerContext,
  usePickerTranslations,
} from "@mui/x-date-pickers/hooks";
import { ruRU } from "@mui/x-date-pickers/locales";
import { PickersLayout } from "@mui/x-date-pickers/PickersLayout";
import { uiColors, uiRadii, uiShadows } from "@/design-system/shared/tokens";
import { JacoDatePicker, JacoTimeWheel } from "@/design-system/shared/ui";

const timeLocaleText = {
  ...ruRU.components.MuiLocalizationProvider.defaultProps.localeText,
  cancelButtonLabel: "Отмена",
  okButtonLabel: "Выбрать",
  timePickerToolbarTitle: "Выберите время",
};

const desktopTimePaperSx = {
  width: 224,
  maxWidth: "calc(100vw - 32px)",
  border: `1px solid ${uiColors.border}`,
  borderRadius: uiRadii.lg,
  boxShadow: uiShadows.overlay,
  overflow: "hidden",
};

function TimePickerLayout(props) {
  const { cancelValueChanges } = usePickerActionsContext();

  const handleKeyDown = (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    cancelValueChanges();
  };

  return (
    <PickersLayout
      {...props}
      onKeyDown={handleKeyDown}
    />
  );
}

function TimeActionBar({ className, sx }) {
  const { value, setValue, acceptValueChanges, cancelValueChanges } = usePickerContext();
  const { cancelButtonLabel, okButtonLabel } = usePickerTranslations();

  const handleAccept = () => {
    // В пустом поле колесо показывает 00:00 до первой прокрутки.
    if (value === null) {
      setValue(dayjs().startOf("day"), { source: "view" });
      return;
    }
    acceptValueChanges();
  };

  return (
    <DialogActions
      className={className}
      sx={sx}
    >
      <Button onClick={cancelValueChanges}>{cancelButtonLabel}</Button>
      <Button onClick={handleAccept}>{okButtonLabel}</Button>
    </DialogActions>
  );
}

function renderTimeWheel({ value, onChange }) {
  return (
    <JacoTimeWheel
      value={value}
      onChange={(next) => onChange(next, "partial")}
      autoFocus
    />
  );
}

export default function DateWithEditableTimePicker(props) {
  const { value, onChange, labelDate = "Дата", labelTime = "Время", disabled, ...rest } = props;

  const dateValue = useMemo(() => (value ? dayjs(value) : null), [value]);
  const timeBeforeInvalidDate = useRef(null);
  const [timePickerKey, resetTimePicker] = useReducer((key) => key + 1, 0);

  const handleDateChange = useCallback(
    (date, context) => {
      if (disabled) return;

      // При смене даты MUI сохраняет прежнее время для «Отмены», поэтому обновляем только TimePicker.
      resetTimePicker();

      if (!date) {
        timeBeforeInvalidDate.current = null;
        onChange?.(null);
        return;
      }

      if (context?.validationError || !date.isValid()) {
        if (dateValue?.isValid()) timeBeforeInvalidDate.current = dateValue;
        onChange?.(dayjs(NaN));
        return;
      }

      const time = dateValue?.isValid() ? dateValue : timeBeforeInvalidDate.current;
      timeBeforeInvalidDate.current = null;
      onChange?.(
        time ? date.hour(time.hour()).minute(time.minute()).startOf("minute") : date.startOf("day"),
      );
    },
    [disabled, dateValue, onChange],
  );

  const handleTimeChange = useCallback(
    (newTime) => {
      if (!newTime) {
        onChange?.(null);
        return;
      }

      const fixedDate = value ? dayjs(value).format("YYYY-MM-DD") : dayjs().format("YYYY-MM-DD");

      const updated = dayjs(`${fixedDate} ${dayjs(newTime).format("HH:mm")}`);

      onChange?.(updated);
    },
    [value, onChange],
  );

  return (
    <Box
      sx={{
        display: "flex",
        gap: 1,
        "@media (max-width: 419px), (min-width: 600px) and (max-width: 899px)": {
          flexDirection: "column",
          gap: 2,
        },
      }}
    >
      <JacoDatePicker
        label={labelDate}
        format="DD.MM.YYYY"
        value={dateValue}
        onChange={handleDateChange}
        disabled={disabled}
        clearable
        sx={{
          "& .MuiPickersOutlinedInput-root": { minHeight: 40, borderRadius: 1 },
          "& .MuiInputLabel-root": { transform: "translate(14px, 9px) scale(1)" },
          "& .MuiInputLabel-root.MuiInputLabel-shrink": {
            transform: "translate(14px, -9px) scale(0.75)",
          },
        }}
      />

      <TimePicker
        key={timePickerKey}
        label={labelTime}
        value={dateValue}
        onChange={handleTimeChange}
        disabled={disabled}
        localeText={timeLocaleText}
        ampm={false}
        format="HH:mm"
        views={["hours", "minutes"]}
        viewRenderers={{ hours: renderTimeWheel, minutes: renderTimeWheel }}
        closeOnSelect={false}
        timeSteps={{ minutes: 5 }}
        slots={{ layout: TimePickerLayout, actionBar: TimeActionBar }}
        slotProps={{
          desktopPaper: { sx: desktopTimePaperSx },
          toolbar: { hidden: true },
          layout: { sx: { gridTemplateColumns: "0 minmax(0, 1fr) 0" } },
          actionBar: {
            sx: {
              "& .MuiButton-root": {
                flex: 1,
                minHeight: 40,
                textTransform: "none",
                borderRadius: uiRadii.md,
              },
            },
          },
          textField: {
            size: "small",
            slotProps: {
              inputLabel: { shrink: true },
              htmlInput: { readOnly: true },
            },
          },
        }}
        {...rest}
      />
    </Box>
  );
}
