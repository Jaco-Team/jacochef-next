"use client";

import { useEffect, useRef, useState } from "react";
import { Box, CircularProgress, Stack } from "@mui/material";
import { JacoAutocomplete, JacoButton, JacoSelect, JacoTextInput } from "@/design-system/shared/ui";
import useApi from "@/src/hooks/useApi";
import { SectionCard } from "./widgets";

const modes = [
  { id: "off", name: "Выключено" },
  { id: "experiment", name: "Эксперимент 50/50" },
  { id: "always", name: "Постоянно для всех" },
];

function validWeight(weight) {
  const n = Number(weight);
  return Number.isInteger(n) && n >= 1 && n <= 100;
}

function readSettings(res) {
  if (!res?.st) {
    throw Object.assign(new Error(res?.text || "Не удалось получить настройки."), { code: res?.code });
  }
  const settings = res.settings;
  if (typeof res.can_edit !== "boolean" || !Number.isInteger(settings?.revision) ||
      !(settings.mode === null || modes.some(m => m.id === settings.mode)) ||
      !Array.isArray(res.items) || !Array.isArray(settings.weights) ||
      !settings.weights.every(row => Number.isInteger(row?.item_id) && validWeight(row.weight))) {
    throw new Error("Сервер вернул неполные настройки выдачи.");
  }
  return res;
}

function errorText(error) {
  return error?.response?.data?.text || error?.message || "Не удалось загрузить настройки.";
}

function SettingsForm({ data, onReload, onSaved, api, saved }) {
  const { settings, items, can_edit: canEdit } = data;
  const [mode, setMode] = useState(settings.mode);
  const [weights, setWeights] = useState(settings.weights);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const catalog = new Map(items.map(item => [item.id, item.name]));
  const selected = new Set(weights.map(row => row.item_id));
  const counts = new Map();
  for (const item of items) counts.set(item.name, (counts.get(item.name) || 0) + 1);
  const label = item => counts.get(item.name) > 1 ? `${item.name} №${item.id}` : item.name;
  const dirty = mode !== settings.mode || weights.length !== settings.weights.length ||
    weights.some((row, i) => row.item_id !== settings.weights[i].item_id ||
      Number(row.weight) !== Number(settings.weights[i].weight));
  const canSave = canEdit && dirty && weights.every(row => validWeight(row.weight));
  const locked = saving || conflict;

  async function save() {
    if (!canSave || locked || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      const res = await api("save_recommendation_settings", {
        revision: settings.revision,
        mode,
        weights: weights.map(row => ({ item_id: row.item_id, weight: Number(row.weight) })),
      });
      onSaved(readSettings(res));
    } catch (err) {
      setConflict(err?.code === "conflict" || err?.response?.data?.code === "conflict");
      setError(errorText(err));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <Stack spacing={2}>
      <SectionCard title="Режим рекомендаций на сайте" note={canEdit ? undefined : "Только просмотр"}>
        <Stack spacing={1.5}>
          {settings.mode === null && (
            <Box>Режим ещё не задан в Шефе. Сайт использует настройку своего окружения.</Box>
          )}
          {canEdit ? (
            <JacoSelect label="Режим выдачи"
              options={settings.mode === null ? [{ id: "environment", name: "По настройке окружения" }, ...modes] : modes}
              value={mode ?? "environment"} allowNone={false} disabled={locked} sx={{ maxWidth: 400 }}
              onChange={e => setMode(e.target.value === "environment" ? null : e.target.value)} />
          ) : settings.mode && <Box>{modes.find(m => m.id === settings.mode)?.name}</Box>}
          <Box sx={{ fontSize: 14, color: "text.secondary" }}>
            В режиме эксперимента рекомендации в карточке блюда видит половина посетителей. В корзине вариант назначается отдельно.
            Половина подходящих посетителей получает текущую выдачу, у второй половины первый сет заменяется дополнением до 300 ₽.
            Соусы и приправы управляются отдельно.
          </Box>
        </Stack>
      </SectionCard>
      <SectionCard title="Приоритет товаров">
        <Stack spacing={2}>
          <Box sx={{ fontSize: 14, color: "text.secondary" }}>
            Товары с весом от 1 до 100 идут выше автоматически подобранных. Больший вес даёт больший приоритет.
            При равных весах порядок определяет алгоритм. У товаров без ручного приоритета вес 0.
          </Box>
          {weights.length === 0 && <Box>Приоритетные товары ещё не выбраны.</Box>}
          {weights.map(row => {
            const known = catalog.has(row.item_id);
            const name = known ? label({ id: row.item_id, name: catalog.get(row.item_id) }) : `Товар №${row.item_id}`;
            return (
              <Box key={row.item_id} sx={{
                display: "grid", gap: 1.5, alignItems: "center",
                gridTemplateColumns: { xs: "minmax(0, 1fr) auto", sm: "minmax(0, 1fr) 120px auto" },
                borderBottom: "1px solid", borderColor: "divider", pb: 1.5,
              }}>
                <Box sx={{ gridColumn: { xs: "1 / -1", sm: "auto" }, overflowWrap: "anywhere" }}>
                  {name}
                  {!known && <Box sx={{ fontSize: 13, color: "text.secondary" }}>Товар недоступен в каталоге</Box>}
                </Box>
                {canEdit ? (
                  <>
                    <JacoTextInput label="Вес" type="number" min={1} max={100} step={1} value={row.weight}
                      inputProps={{ "aria-label": `Вес товара «${name}»` }}
                      disabled={!known || locked} error={!validWeight(row.weight)}
                      helperText={validWeight(row.weight) ? undefined : "Целое число от 1 до 100"}
                      onChange={e => {
                        const weight = e.target.value;
                        setWeights(prev => prev.map(r => r.item_id === row.item_id ? { ...r, weight } : r));
                      }} />
                    <JacoButton tone="secondary" compact disabled={locked} aria-label={`Убрать «${name}»`}
                      onClick={() => setWeights(prev => prev.filter(r => r.item_id !== row.item_id))}>Убрать</JacoButton>
                  </>
                ) : <Box>Вес {row.weight}</Box>}
              </Box>
            );
          })}
          {canEdit && (
            <JacoAutocomplete label="Добавить товар по названию" value={null} inputValue={query}
              options={items.filter(item => !selected.has(item.id))} disabled={locked}
              noOptionsText="Товары не найдены" getOptionLabel={label}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              slotProps={{ popper: { allowAdaptivePlacement: true } }}
              onInputChange={(_, value, reason) => setQuery(reason === "input" ? value : "")}
              onChange={(_, item) => {
                if (item && !selected.has(item.id)) setWeights(prev => [...prev, { item_id: item.id, weight: 1 }]);
                setQuery("");
              }} />
          )}
        </Stack>
      </SectionCard>
      <Box sx={{ fontSize: 14, color: "text.secondary" }}>
        Если поменять веса во время эксперимента, отчёт за этот период учтёт оба набора весов.
        Для оценки одного набора сохраните его до запуска и используйте до конца теста.
      </Box>
      {error && <Box role="alert" color="error.main">{error}</Box>}
      {saved && !dirty && !error && <Box role="status">Настройки выдачи сохранены.</Box>}
      {canEdit && (
        <Box>
          {conflict ? (
            <JacoButton tone="secondary" onClick={onReload}>Загрузить актуальные настройки</JacoButton>
          ) : (
            <JacoButton disabled={!canSave} loading={saving} onClick={save}>Сохранить настройки</JacoButton>
          )}
        </Box>
      )}
    </Stack>
  );
}

export default function RecommendationSettings() {
  const { api_laravel } = useApi("site_step_conversion");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const res = readSettings(await api_laravel("get_recommendation_settings"));
        if (current) setData(res);
      } catch (err) {
        if (current) setError(errorText(err));
      }
    }
    load();
    return () => { current = false; };
  }, [api_laravel, attempt]);

  function reload() {
    setData(null);
    setSaved(false);
    setError("");
    setAttempt(prev => prev + 1);
  }

  if (error) return (
    <Stack spacing={1} alignItems="flex-start">
      <Box role="alert">{error}</Box>
      <JacoButton tone="secondary" onClick={reload}>Повторить загрузку</JacoButton>
    </Stack>
  );
  if (!data) return (
    <Stack role="status" direction="row" spacing={1} alignItems="center">
      <CircularProgress size={18} aria-hidden="true" /><span>Загружаем настройки выдачи…</span>
    </Stack>
  );
  return <SettingsForm key={data.settings.revision} data={data} api={api_laravel} saved={saved}
    onReload={reload} onSaved={res => { setSaved(true); setData(res); }} />;
}
