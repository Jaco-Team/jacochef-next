import { useId, useLayoutEffect, useRef, useState } from "react";
import { Box } from "@mui/material";
import dayjs from "dayjs";

import { uiColors, uiControl, uiRadii, uiTypography } from "../tokens";

const rowHeight = uiControl.compactHeight;
const hours = Array.from({ length: 24 }, (_, i) => i);
const minutes = Array.from({ length: 12 }, (_, i) => i * 5);

const columnSx = {
  position: "relative",
  height: `${5 * rowHeight}px`,
  flex: 1,
  overflowY: "scroll",
  overscrollBehaviorY: "contain",
  scrollSnapType: "y mandatory",
  scrollbarGutter: "stable",
  scrollbarWidth: "thin",
  "@supports selector(::-webkit-scrollbar)": { scrollbarWidth: "auto" },
  "&::-webkit-scrollbar": { width: "8px" },
  "&::-webkit-scrollbar-track": { backgroundColor: uiColors.surfaceMuted },
  "&::-webkit-scrollbar-thumb": { backgroundColor: uiColors.textMuted, borderRadius: uiRadii.xs },
  "&:focus-visible": { outline: `2px solid ${uiColors.primary}`, outlineOffset: -2 },
  "& > div": {
    ...uiTypography.bodyLarge,
    height: `${rowHeight}px`,
    display: "grid",
    placeItems: "center",
    color: uiColors.textMuted,
    userSelect: "none",
    cursor: "pointer",
  },
  '& [role="option"]': { scrollSnapAlign: "center" },
  '& [aria-selected="true"]': { color: uiColors.primary, fontWeight: 600, fontSize: 24 },
};

function WheelColumn({ label, unit, options, value, onSelect, autoFocus }) {
  const list = useRef(null);
  const id = useId();
  const selected = options.indexOf(value);

  useLayoutEffect(() => {
    const node = list.current;
    // Не прерываем инерцию прокрутки, если выбранный ряд уже ближе всех к центру.
    if (Math.round(node.scrollTop / rowHeight) !== selected) node.scrollTop = selected * rowHeight;
  }, [selected]);

  useLayoutEffect(() => {
    if (autoFocus) list.current.focus({ preventScroll: true });
  }, [autoFocus]);

  const handleKeyDown = (event) => {
    const index = {
      ArrowUp: Math.max(0, selected - 1),
      ArrowDown: Math.min(options.length - 1, selected + 1),
      Home: 0,
      End: options.length - 1,
    }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    onSelect(options[index]);
  };

  const handleScroll = (event) => {
    const index = Math.round(event.currentTarget.scrollTop / rowHeight);
    if (index !== selected && options[index] !== undefined) onSelect(options[index]);
  };

  const rows = [...options.slice(-2), ...options, ...options.slice(0, 2)];
  return (
    <Box
      ref={list}
      role="listbox"
      tabIndex={0}
      aria-label={label}
      aria-activedescendant={`${id}-${value}`}
      onKeyDown={handleKeyDown}
      onScroll={handleScroll}
      sx={columnSx}
    >
      {rows.map((number, index) => {
        const duplicate = index < 2 || index >= options.length + 2;
        return (
          <div
            key={index}
            {...(duplicate
              ? { "aria-hidden": true }
              : {
                  role: "option",
                  id: `${id}-${number}`,
                  "aria-label": `${number} ${unit}`,
                  "aria-selected": number === value,
                })}
            onClick={() => {
              list.current.focus({ preventScroll: true });
              onSelect(number);
            }}
          >
            {String(number).padStart(2, "0")}
          </div>
        );
      })}
    </Box>
  );
}

export default function JacoTimeWheel({ value, onChange, autoFocus = false }) {
  const time = value ?? dayjs().startOf("day");
  const draft = useRef(time);
  const [initialMinute] = useState(() => time.minute());
  const extraMinute = time.minute() % 5 ? time.minute() : initialMinute;
  const minuteOptions = extraMinute % 5 ? [...minutes, extraMinute].sort((a, b) => a - b) : minutes;

  useLayoutEffect(() => {
    draft.current = time;
  }, [time]);

  const select = (unit, number) => {
    // Обе колонки могут прокрутиться до следующего рендера.
    draft.current = draft.current.set(unit, number);
    onChange(draft.current);
  };

  return (
    <Box
      sx={{
        display: "flex",
        gap: 2,
        width: "100%",
        position: "relative",
        fontVariantNumeric: "tabular-nums",
        "&::before": {
          content: '":"',
          position: "absolute",
          insetInline: 0,
          top: `${2 * rowHeight}px`,
          height: `${rowHeight}px`,
          display: "grid",
          placeItems: "center",
          backgroundColor: uiColors.primarySoft,
          borderRadius: uiRadii.sm,
          color: uiColors.primary,
          fontWeight: 600,
          pointerEvents: "none",
        },
      }}
    >
      <WheelColumn
        label="Выбрать часы"
        unit="часов"
        options={hours}
        value={time.hour()}
        autoFocus={autoFocus}
        onSelect={(number) => select("hour", number)}
      />
      <WheelColumn
        label="Выбрать минуты"
        unit="минут"
        options={minuteOptions}
        value={time.minute()}
        onSelect={(number) => select("minute", number)}
      />
    </Box>
  );
}
