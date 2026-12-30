"use client";

import { useEffect, useState } from "react";
import { Box, Button, CircularProgress, MenuItem, Select, Stack, Typography } from "@mui/material";

export default function CompetitorRunComparison({ api, sourceCode }) {
  const [open, setOpen] = useState(false);
  const [runs, setRuns] = useState([]);
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    setOpen(false);
    setRuns([]);
    setBefore("");
    setAfter("");
    setResult(null);
    setError("");
  }, [sourceCode]);
  useEffect(() => {
    if (!open || !sourceCode) return;
    let active = true;
    setLoading(true);
    setError("");
    api("get_parse_history", { source_code: sourceCode, limit: 100 })
      .then((res) => {
        if (!res?.st) throw new Error(res?.message || res?.text || "История недоступна");
        if (!active) return;
        const valid = (res.runs || []).filter(
          (run) => run.status === "completed" && run.error_count === 0 && run.item_count > 0,
        );
        setRuns(valid);
        setAfter(String(valid[0]?.id || ""));
        setBefore(String(valid[1]?.id || ""));
        setTruncated(Boolean(res.truncated));
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, sourceCode, api]);
  const compare = async () => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await api("compare_parse_runs", {
        source_code: sourceCode,
        before_id: before,
        after_id: after,
      });
      if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось сравнить запуски");
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  const label = (run) => `${run.finished_at} · ${run.item_count} товаров · №${run.id}`;
  const section = (title, count, items, showChanges = false) => (
    <Box sx={{ mt: 1 }}>
      <Typography variant="subtitle2">
        {title}: {count}
        {count > items.length ? ` (показано ${items.length})` : ""}
      </Typography>
      {items.map((item) => (
        <Box
          key={item.source_item_id}
          sx={{ py: 0.5 }}
        >
          <Typography variant="body2">
            {item.dish_name} · {item.category || "—"} · {item.price ?? "—"} {item.currency || ""}
          </Typography>
          {showChanges &&
            Object.entries(item.changes || {}).map(([field, change]) => (
              <Typography
                key={field}
                variant="body2"
                color="text.secondary"
              >
                {{
                  dish_name: "Название",
                  category: "Категория",
                  price: "Цена",
                  final_price: "Итоговая цена",
                  list_price: "Цена без скидки",
                  discount: "Скидка",
                  weight: "Вес",
                  composition: "Состав",
                }[field] || field}
                : {change.before || "—"} → {change.after || "—"}
              </Typography>
            ))}
        </Box>
      ))}
    </Box>
  );
  return (
    <Box sx={{ mt: 2, mb: 1 }}>
      <Button onClick={() => setOpen((value) => !value)}>
        {open ? "Скрыть сравнение запусков" : "Сравнить отдельные запуски"}
      </Button>
      {open && (
        <Box sx={{ p: 1 }}>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mb: 1 }}
          >
            Архив содержит сохранённые запуски, включая несколько за день; старые запуски до его
            включения не восстановлены. Отсутствие в снимке не доказывает удаление товара.
            {truncated ? " Показаны последние 100 запусков." : ""}
          </Typography>
          {loading && (
            <CircularProgress
              size={22}
              aria-label="Загрузка истории запусков"
            />
          )}
          {error && (
            <Typography
              color="error"
              variant="body2"
            >
              {error}
            </Typography>
          )}
          {!loading && runs.length < 2 && !error && (
            <Typography variant="body2">
              Для сравнения нужны два успешных сохранённых запуска.
            </Typography>
          )}
          {runs.length >= 2 && (
            <Stack
              direction={{ xs: "column", md: "row" }}
              spacing={1}
            >
              <Select
                size="small"
                aria-label="Предыдущий запуск"
                value={before}
                onChange={(e) => {
                  setBefore(e.target.value);
                  setResult(null);
                }}
                disabled={loading}
              >
                {runs.map((run) => (
                  <MenuItem
                    key={run.id}
                    value={String(run.id)}
                  >
                    {label(run)}
                  </MenuItem>
                ))}
              </Select>
              <Select
                size="small"
                aria-label="Текущий запуск"
                value={after}
                onChange={(e) => {
                  setAfter(e.target.value);
                  setResult(null);
                }}
                disabled={loading}
              >
                {runs.map((run) => (
                  <MenuItem
                    key={run.id}
                    value={String(run.id)}
                  >
                    {label(run)}
                  </MenuItem>
                ))}
              </Select>
              <Button
                variant="outlined"
                onClick={compare}
                disabled={loading || !before || !after || before === after}
              >
                Сравнить
              </Button>
            </Stack>
          )}
          {result && (
            <Box sx={{ maxHeight: "40dvh", overflow: "auto", mt: 1 }}>
              {section("Появились в снимке", result.added_count, result.added)}
              {section("Отсутствуют в текущем снимке", result.missing_count, result.missing)}
              {section("Изменились", result.changed_count, result.changed, true)}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}
