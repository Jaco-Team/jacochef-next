import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import dayjs from "dayjs";

import { JacoButton, JacoCityCafe, JacoDatePicker, JacoSurface } from "@/design-system/shared/ui";

import { defaultPeriod } from "./crmDashboardQuery";

const dateBoxSx = { flex: "1 1 160px", minWidth: 150, maxWidth: { sm: 220 } };

/**
 * Собственный фильтр дашборда: кафе и период. Фильтры таблицы клиентов на дашборд не влияют.
 * onSubmit({ points, start, end }) — один раз сам, когда пришёл список кафе, дальше по кнопке.
 */
export default function CrmDashboardFilters({ points, loading, onSubmit, showAlert }) {
  const [initial] = useState(defaultPeriod);
  const [selectedPoints, setSelectedPoints] = useState([]);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const submittedOnce = useRef(false);

  useEffect(() => {
    if (submittedOnce.current || !points?.length) return;
    submittedOnce.current = true;
    setSelectedPoints(points);
    onSubmit({ points, ...initial });
  }, [points, initial, onSubmit]);

  const submit = () => {
    if (!selectedPoints.length) {
      showAlert("Выберите кафе", false);
      return;
    }
    if (!start || !end || dayjs(end).isBefore(dayjs(start))) {
      showAlert("Проверьте период: дата «до» раньше даты «от»", false);
      return;
    }
    onSubmit({ points: selectedPoints, start, end });
  };

  return (
    <JacoSurface
      component="section"
      aria-label="Фильтр дашборда"
      sx={{ p: 2, display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 2 }}
    >
      <Box sx={{ flex: "1 1 280px", maxWidth: { sm: 440 }, minWidth: 0 }}>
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
      <Box sx={dateBoxSx}>
        <JacoDatePicker
          label="Период от"
          value={start}
          maxDate={end || undefined}
          onChange={(value) => setStart(value?.format?.("YYYY-MM-DD") || "")}
        />
      </Box>
      <Box sx={dateBoxSx}>
        <JacoDatePicker
          label="до"
          value={end}
          minDate={start || undefined}
          onChange={(value) => setEnd(value?.format?.("YYYY-MM-DD") || "")}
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
