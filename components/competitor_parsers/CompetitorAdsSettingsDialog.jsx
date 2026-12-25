"use client";

import { useState } from "react";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { Box, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import {
  JacoAlert,
  JacoAutocomplete,
  JacoButton,
  JacoModal,
  JacoSelect,
  JacoTextInput,
} from "@/design-system/shared/ui";
import { DEVICES, PROVIDERS, REGIONS } from "./competitorAdsReportOptions";

const normalizeQueries = (value) => [
  ...new Set(
    String(value || "")
      .split("\n")
      .map((query) => query.trim())
      .filter(Boolean),
  ),
];

function LimitHelp({ label, children }) {
  return (
    <Tooltip
      describeChild
      title={children}
    >
      <IconButton
        size="small"
        edge="end"
        aria-label={label}
      >
        <InfoOutlinedIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}

export default function CompetitorAdsSettingsDialog({
  initialReport,
  report,
  api,
  canEdit,
  busy,
  setBusy,
  onClose,
  onReload,
}) {
  const capabilities = report?.capabilities;
  const [draft, setDraft] = useState(() => ({
    ...initialReport.settings,
    provider:
      initialReport.settings.provider === "browser_import" &&
      !initialReport.capabilities?.browser_collector_available
        ? "yandex_search_api"
        : initialReport.settings.provider,
    queries: (initialReport.settings.queries || []).join("\n"),
    regions: [...(initialReport.settings.regions || [])],
    devices: [...(initialReport.settings.devices || [])],
  }));
  const [saveError, setSaveError] = useState("");
  const queries = normalizeQueries(draft.queries);
  const combinations = queries.length * draft.regions.length * draft.devices.length;
  const downloadCollectorConfig = () => {
    const settings = report?.settings;
    if (!settings) return;
    const config = {
      queries: settings.queries,
      regions: settings.regions,
      devices: settings.devices,
      max_requests_per_run: settings.max_requests_per_run,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(config, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "competitor-ads-collector.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const save = async () => {
    if (!canEdit) return;
    const maximum = Number(draft.max_requests_per_run);
    const daily = Number(draft.daily_request_limit);
    if (
      !queries.length ||
      !draft.regions.length ||
      !draft.devices.length ||
      !Number.isInteger(maximum) ||
      maximum < 1 ||
      maximum > 100 ||
      !Number.isInteger(daily) ||
      daily < 1
    ) {
      setSaveError(
        "Укажите запросы, города, устройство и положительные целые лимиты; максимум за запуск — 100.",
      );
      return;
    }
    setBusy(true);
    try {
      const res = await api("update_ads_settings", {
        expected_version: initialReport.version,
        settings: {
          ...draft,
          queries,
          max_requests_per_run: maximum,
          daily_request_limit: daily,
          schedule_enabled: false,
        },
      });
      if (!res?.st)
        throw new Error(
          res?.message ||
            res?.text ||
            "Не удалось сохранить настройки. Возможно, версия изменена: загрузите настройки заново.",
        );
      onReload();
    } catch (error) {
      setSaveError(error.message || "Не удалось сохранить настройки");
    } finally {
      setBusy(false);
    }
  };
  return (
    <JacoModal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      title="Настройки сбора рекламы"
      maxWidth="sm"
      actions={
        <>
          <JacoButton
            tone="secondary"
            disabled={busy}
            onClick={onClose}
          >
            Отмена
          </JacoButton>
          <JacoButton
            loading={busy}
            onClick={save}
          >
            Сохранить
          </JacoButton>
        </>
      }
    >
      {draft && (
        <Stack spacing={2}>
          {saveError && (
            <JacoAlert severity="error">
              {saveError}
              <Box>
                <JacoButton
                  compact
                  tone="secondary"
                  disabled={busy}
                  onClick={onReload}
                >
                  Загрузить настройки заново
                </JacoButton>
              </Box>
            </JacoAlert>
          )}
          <JacoTextInput
            label="Запросы — по одному на строку"
            multiline
            minRows={3}
            maxRows={5}
            value={draft.queries}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, queries: event.target.value })}
          />
          <JacoAutocomplete
            label="Города"
            multiple
            options={REGIONS}
            value={REGIONS.filter((item) => draft.regions.includes(item.id))}
            disabled={busy}
            onChange={(_, value) => setDraft({ ...draft, regions: value.map((item) => item.id) })}
          />
          <JacoSelect
            label="Устройства"
            multiple
            allowNone={false}
            options={DEVICES}
            value={draft.devices}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, devices: event.target.value })}
          />
          <JacoSelect
            label="Источник"
            allowNone={false}
            options={PROVIDERS.filter(
              (provider) =>
                provider.id !== "browser_import" || capabilities?.browser_collector_available,
            )}
            value={draft.provider}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, provider: event.target.value })}
          />
          <Typography
            variant="body2"
            color="text.secondary"
          >
            {queries.length} запроса × {draft.regions.length} города × {draft.devices.length}{" "}
            устройства = {combinations} поисковых выдач.
          </Typography>
          {draft.provider === "yandex_search_api" &&
            combinations > Number(draft.max_requests_per_run) && (
              <JacoAlert severity="warning">
                Лимит за запуск охватывает только {draft.max_requests_per_run} из {combinations}{" "}
                выдач. Увеличьте его для полного сбора.
              </JacoAlert>
            )}
          {report?.settings?.provider === "browser_import" &&
            !capabilities?.browser_collector_available && (
              <JacoAlert severity="info">
                Браузерный сервис недоступен. Для нового сбора выберите доступный источник и
                сохраните настройки.
              </JacoAlert>
            )}
          {draft.provider === "browser_import" && (
            <JacoButton
              tone="secondary"
              onClick={downloadCollectorConfig}
            >
              Скачать сохранённую конфигурацию коллектора
            </JacoButton>
          )}
          <JacoAlert severity="info">
            {draft.provider === "browser_import"
              ? "В браузере один запуск собирает один выбранный запрос, город и устройство. CAPTCHA решается вручную."
              : "Полный сбор обрабатывает запросы для каждого города и устройства в пределах лимитов. Запросы оплачиваются по тарифу Яндекса."}
          </JacoAlert>
          <JacoTextInput
            label="Максимум запросов за запуск"
            type="number"
            min={1}
            max={100}
            step={1}
            inputAdornment={{
              endAdornment: (
                <LimitHelp label="О лимите на запуск">
                  Один запрос Search API — одна комбинация фразы, города и устройства.
                  {combinations > 100
                    ? ` Сейчас комбинаций ${combinations}, а максимум — 100. Для полного сбора сократите набор.`
                    : combinations > 0
                      ? ` Для полного сбора поставьте не меньше ${combinations} и оставьте столько же в суточном лимите.`
                      : " Для полного сбора поставьте лимит по числу комбинаций."}
                  {" При меньшем лимите часть комбинаций пропускается."}
                </LimitHelp>
              ),
            }}
            value={draft.max_requests_per_run}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, max_requests_per_run: event.target.value })}
          />
          <JacoTextInput
            label="Суточный лимит запросов"
            type="number"
            min={1}
            step={1}
            max={100}
            inputAdornment={{
              endAdornment: (
                <LimitHelp label="О суточном лимите">
                  Общий лимит заданий Search API за день по Самаре. Учитываются и задания с ошибкой.
                  Для одного полного сбора в день поставьте число комбинаций, для двух — удвойте
                  его, если позволяет бюджет. После исчерпания сбор доступен с полуночи по Самаре.
                </LimitHelp>
              ),
            }}
            value={draft.daily_request_limit}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, daily_request_limit: event.target.value })}
          />
        </Stack>
      )}
    </JacoModal>
  );
}
