"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import dayjs from "dayjs";

import {
  JacoButton,
  JacoCityCafe,
  JacoDatePicker,
  JacoSelect,
  JacoSurface,
} from "@/design-system/shared/ui";

import { ALL_SOURCE_KEYS, defaultPeriod, SOURCE_FILTER_OPTIONS } from "./dashboardQuery";

const fieldBoxSx = { flex: "1 1 180px", minWidth: 160, maxWidth: { sm: 220 } };

/**
 * Фильтр вкладок «Дашборд» и «Продажи»: кафе, период, направления.
 * onSubmit({ points, start, end, sources }) — один раз сам, когда пришёл список кафе, дальше по кнопке «Показать».
 */
export default function DashboardFilters({ points, loading, onSubmit, openAlert, ariaLabel }) {
  const initial = useMemo(defaultPeriod, []);
  const [selectedPoints, setSelectedPoints] = useState(points ?? []);
  const [dateStart, setDateStart] = useState(initial.start);
  const [dateEnd, setDateEnd] = useState(initial.end);
  const [selectedSources, setSelectedSources] = useState(ALL_SOURCE_KEYS);
  const submittedOnce = useRef(false);

  useEffect(() => {
    if (submittedOnce.current || !points?.length) return;
    submittedOnce.current = true;
    setSelectedPoints(points);
    onSubmit({ points, start: initial.start, end: initial.end, sources: ALL_SOURCE_KEYS });
  }, [points, initial, onSubmit]);

  const submit = () => {
    if (!selectedPoints.length) {
      openAlert?.(false, "Выберите кафе");
      return;
    }
    if (!dateStart || !dateEnd || dayjs(dateEnd).isBefore(dayjs(dateStart))) {
      openAlert?.(false, "Проверьте период: дата «до» раньше даты «от»");
      return;
    }

    const sources = selectedSources.length ? selectedSources : ALL_SOURCE_KEYS;
    setSelectedSources(sources);
    onSubmit({ points: selectedPoints, start: dateStart, end: dateEnd, sources });
  };

  return (
    <JacoSurface
      component="section"
      aria-label={ariaLabel}
      sx={{
        p: 2,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-end",
        gap: 2,
      }}
    >
      <Box sx={{ flex: "1 1 280px", maxWidth: 440, minWidth: 0 }}>
        <JacoCityCafe
          label="Кафе"
          placeholder="Выберите кафе"
          withAll
          withOrganizationMode={false}
          points={points ?? []}
          value={selectedPoints}
          onChange={(value) => setSelectedPoints(value || [])}
        />
      </Box>
      <Box sx={fieldBoxSx}>
        <JacoDatePicker
          label="Период от"
          value={dateStart}
          maxDate={dateEnd || undefined}
          onChange={(value) => setDateStart(value?.format?.("YYYY-MM-DD") || "")}
        />
      </Box>
      <Box sx={fieldBoxSx}>
        <JacoDatePicker
          label="до"
          value={dateEnd}
          minDate={dateStart || undefined}
          onChange={(value) => setDateEnd(value?.format?.("YYYY-MM-DD") || "")}
        />
      </Box>
      <Box sx={fieldBoxSx}>
        <JacoSelect
          label="По направлениям"
          multiple
          withCheckboxes
          allowNone={false}
          selectAllLabel="Все"
          noneLabel="Все"
          options={SOURCE_FILTER_OPTIONS}
          value={selectedSources}
          onChange={(event) =>
            setSelectedSources(Array.isArray(event.target.value) ? event.target.value : [])
          }
          onClose={() => {
            if (!selectedSources.length) setSelectedSources(ALL_SOURCE_KEYS);
          }}
        />
      </Box>
      <JacoButton
        loading={loading}
        onClick={submit}
        sx={{ minWidth: 140, width: { xs: "100%", sm: "auto" } }}
      >
        Показать
      </JacoButton>
    </JacoSurface>
  );
}
