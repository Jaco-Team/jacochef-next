"use client";

import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import CompetitorAdsChallenge from "./CompetitorAdsChallenge";
import {
  Alert,
  Box,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import {
  JacoAlert,
  JacoAutocomplete,
  JacoButton,
  JacoDatePicker,
  JacoModal,
  JacoSearchField,
  JacoSelect,
  JacoSurface,
  JacoTextInput,
} from "@/design-system/shared/ui";

const REGIONS = [
  { id: 51, name: "Самара" },
  { id: 240, name: "Тольятти" },
];
const DEVICES = [
  { id: "desktop", name: "Компьютер" },
  { id: "mobile", name: "Телефон" },
];
const PROVIDERS = [
  { id: "browser_import", name: "Бесплатный самостоятельный сбор" },
  { id: "yandex_search_api", name: "Официальный Yandex Search API (по тарифу Яндекса)" },
];
const STATUS = {
  queued: "В очереди",
  running: "Выполняется",
  success_with_ads: "Собран с объявлениями",
  success_no_ads: "Объявления не обнаружены в этом сборе",
  captcha: "Капча",
  incomplete: "Неполный сбор",
  error: "Ошибка",
};
const stamp = (value) =>
  value && dayjs(value).isValid() ? dayjs(value).format("DD.MM.YYYY HH:mm") : "—";
const text = (value) => (value == null || value === "" ? "—" : String(value));
const extensionText = (value) => (typeof value === "string" ? value : JSON.stringify(value));
const priceText = (price) => {
  if (
    !price ||
    typeof price.amount !== "number" ||
    !Number.isFinite(price.amount) ||
    price.amount <= 0 ||
    price.currency !== "RUB"
  )
    return "—";
  return `${price.is_from ? "от " : ""}${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(price.amount)} ₽`;
};

export default function CompetitorAdsReport({ api, onError, canEdit = false, canRun = false }) {
  const apiRef = useRef(api);
  const errorRef = useRef(onError);
  apiRef.current = api;
  errorRef.current = onError;
  const [dateFrom, setDateFrom] = useState(null);
  const [dateTo, setDateTo] = useState(null);
  const [region, setRegion] = useState("");
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [pollStopped, setPollStopped] = useState(false);
  const [selected, setSelected] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [expectedVersion, setExpectedVersion] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [busy, setBusy] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [collectorDraft, setCollectorDraft] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const mounted = useRef(false);
  const startingChallenge = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const openCollector = (attempt = null) => {
    const settings = report?.settings;
    if (!canRun || !settings || startingChallenge.current || challenge) return;
    setHistoryOpen(false);
    setCollectorDraft({
      query: attempt?.query || settings.queries?.[0] || "",
      region_id: Number(attempt?.region_id || settings.regions?.[0] || 51),
      device: attempt?.device || settings.devices?.[0] || "desktop",
    });
  };
  const startChallenge = async () => {
    if (!canRun || startingChallenge.current || !collectorDraft?.query) return;
    startingChallenge.current = true;
    setBusy(true);
    try {
      const res = await apiRef.current("start_ads_challenge", collectorDraft);
      if (!res?.st || !res.session?.id)
        throw new Error(res?.message || res?.text || "Сборщик недоступен");
      if (!mounted.current) {
        apiRef.current("cancel_ads_challenge", { session_id: res.session.id }).catch(() => {});
        return;
      }
      setCollectorDraft(null);
      if (res.session.status === "completed") setRefresh((value) => value + 1);
      else setChallenge(res.session);
      if (res.session.status === "error")
        errorRef.current?.(res.session.error_code || "Сборщик недоступен");
    } catch (error) {
      if (mounted.current)
        errorRef.current?.(
          error?.response?.data?.message ||
            error?.response?.data?.text ||
            error.message ||
            "Сборщик недоступен",
        );
    } finally {
      startingChallenge.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const invalidDates = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  useEffect(() => {
    if (invalidDates) {
      setReport(null);
      setLoading(false);
      return;
    }
    let active = true;
    let timer;
    let polls = 0;
    setReport(null);
    setLoadError("");
    setPollStopped(false);
    setLoading(true);
    const load = async () => {
      try {
        const res = await apiRef.current("get_ads_report", {
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          region_id: region ? Number(region) : undefined,
          query: query || undefined,
        });
        if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось загрузить рекламу");
        if (!active) return;
        setReport(res);
        setLoadError("");
        if (
          [...(res.jobs || []), ...(res.runs || [])].some((run) =>
            ["queued", "running"].includes(run.status),
          )
        ) {
          if (polls++ < 60) timer = setTimeout(load, 5000);
          else setPollStopped(true);
        }
      } catch (error) {
        if (active) setLoadError(error.message || "Не удалось загрузить рекламу");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [dateFrom, dateTo, region, query, refresh, invalidDates]);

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
  const openSettings = () => {
    setDraft({
      ...report.settings,
      queries: (report.settings.queries || []).join("\n"),
      regions: [...(report.settings.regions || [])],
      devices: [...(report.settings.devices || [])],
    });
    setExpectedVersion(report.version);
    setSaveError("");
  };
  const save = async () => {
    const queries = [
      ...new Set(
        draft.queries
          .split("\n")
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    ];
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
      const res = await apiRef.current("update_ads_settings", {
        expected_version: expectedVersion,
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
      setDraft(null);
      setRefresh((value) => value + 1);
    } catch (error) {
      setSaveError(error.message || "Не удалось сохранить настройки");
    } finally {
      setBusy(false);
    }
  };
  const run = async () => {
    setBusy(true);
    try {
      const res = await apiRef.current("run_ads_collection", {});
      if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось запустить сбор");
      setRunOpen(false);
      setRefresh((value) => value + 1);
    } catch (error) {
      errorRef.current?.(error.message || "Не удалось запустить сбор");
    } finally {
      setBusy(false);
    }
  };
  const capabilities = report?.capabilities;
  const officialReady =
    report?.settings?.provider === "yandex_search_api" &&
    capabilities?.search_api_configured &&
    capabilities?.search_api_enabled;
  const activeRun = [...(report?.jobs || []), ...(report?.runs || [])].some((item) =>
    ["queued", "running"].includes(item.status),
  );
  const observations = report?.observations || [];
  const receiptCount =
    Number.isInteger(receipt?.observation_count) && receipt.observation_count >= 0
      ? receipt.observation_count
      : null;
  const newlySavedCount =
    Number.isInteger(receipt?.imported_observation_count) && receipt.imported_observation_count >= 0
      ? receipt.imported_observation_count
      : null;
  const receiptDate = (value) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && dayjs(value).isValid()
      ? value.slice(0, 10)
      : null;
  const showResult = () => {
    const from = receiptDate(receipt?.collected_at_from);
    const to = receiptDate(receipt?.collected_at_to);
    if (!from || !to) return;
    setDateFrom(from);
    setDateTo(to);
    setRegion(String(receipt.region_id));
    setQuery(receipt.query);
    setRefresh((value) => value + 1);
  };

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
      >
        <JacoDatePicker
          label="Дата с"
          value={dateFrom}
          clearable
          onChange={(value) => {
            if (!value || value.isValid()) setDateFrom(value ? value.format("YYYY-MM-DD") : null);
          }}
        />
        <JacoDatePicker
          label="Дата по"
          value={dateTo}
          clearable
          onChange={(value) => {
            if (!value || value.isValid()) setDateTo(value ? value.format("YYYY-MM-DD") : null);
          }}
        />
        <JacoSelect
          label="Город"
          options={REGIONS}
          value={region || "none"}
          noneLabel="Все города"
          onChange={(event) => setRegion(event.target.value === "none" ? "" : event.target.value)}
        />
        <JacoSearchField
          label="Поисковый запрос"
          value={query}
          onValueChange={setQuery}
          minLength={1}
          fullWidth
        />
      </Stack>
      <Stack
        direction="row"
        sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}
      >
        <JacoButton
          tone="secondary"
          loading={loading}
          onClick={() => setRefresh((value) => value + 1)}
        >
          Обновить
        </JacoButton>
        <JacoButton
          tone="secondary"
          onClick={() => setHistoryOpen(true)}
        >
          История сбора
        </JacoButton>
        <JacoButton
          tone="secondary"
          disabled={!report?.settings || !canEdit || busy}
          onClick={openSettings}
        >
          Настройки
        </JacoButton>
        {report?.settings?.provider === "browser_import" && (
          <JacoButton
            disabled={
              !canRun || busy || loading || Boolean(challenge) || !report.settings.queries?.length
            }
            onClick={() => openCollector()}
          >
            Открыть сборщик
          </JacoButton>
        )}
        {officialReady && (
          <JacoButton
            disabled={!canRun || busy || activeRun || loading}
            onClick={() => setRunOpen(true)}
          >
            Собрать рекламу
          </JacoButton>
        )}
      </Stack>
      {receipt && (
        <JacoAlert
          isOpen={Boolean(receipt)}
          severity={receiptCount === 0 ? "warning" : "success"}
          onClose={() => setReceipt(null)}
        >
          <Stack spacing={1}>
            <Typography variant="body2">
              {receiptCount === 0
                ? "Сбор сохранён, объявления не обнаружены в доступной части выдачи."
                : receiptCount === null
                  ? "Сбор сохранён."
                  : newlySavedCount === null
                    ? `Объявлений в сборе: ${receiptCount}.`
                    : `Объявлений в сборе: ${receiptCount}. Новых сохранено: ${newlySavedCount}.`}
            </Typography>
            <Stack
              direction="row"
              sx={{ flexWrap: "wrap", gap: 1 }}
            >
              {receiptDate(receipt.collected_at_from) && receiptDate(receipt.collected_at_to) && (
                <JacoButton
                  compact
                  tone="secondary"
                  onClick={showResult}
                >
                  Показать результат
                </JacoButton>
              )}
              <JacoButton
                compact
                tone="secondary"
                onClick={() => setHistoryOpen(true)}
              >
                История сбора
              </JacoButton>
            </Stack>
          </Stack>
        </JacoAlert>
      )}
      {report?.settings?.provider === "yandex_search_api" && !officialReady && (
        <Alert severity="info">
          Для ручного сбора нужны настроенный и включённый официальный Yandex Search API.
        </Alert>
      )}
      {invalidDates && (
        <Alert severity="warning">Дата начала должна быть не позже даты окончания.</Alert>
      )}
      {loadError && <Alert severity="error">{loadError}</Alert>}
      {report?.truncated && (
        <Alert severity="warning">Показана часть данных. Сузьте период или поисковый запрос.</Alert>
      )}
      <JacoSurface>
        <TableContainer sx={{ maxHeight: "50dvh", overflow: "auto" }}>
          <Table
            stickyHeader
            size="small"
            aria-label="Наблюдения рекламы конкурентов"
          >
            <TableHead>
              <TableRow>
                {[
                  "Дата и время",
                  "Город",
                  "Конкурент",
                  "Заголовок объявления",
                  "Цена в объявлении",
                  "",
                ].map((label, index) => (
                  <TableCell key={index}>{label}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {observations.map((row) => {
                return (
                  <TableRow
                    key={row.id}
                    hover
                  >
                    <TableCell>{stamp(row.collected_at)}</TableCell>
                    <TableCell>{text(row.region_name)}</TableCell>
                    <TableCell>{text(row.domain)}</TableCell>
                    <TableCell sx={{ minWidth: 240, maxWidth: 520, overflowWrap: "anywhere" }}>
                      {text(row.title)}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {priceText(row.advertised_price)}
                    </TableCell>
                    <TableCell>
                      <JacoButton
                        compact
                        tone="secondary"
                        onClick={() => setSelected(row)}
                      >
                        Подробнее
                      </JacoButton>
                    </TableCell>
                  </TableRow>
                );
              })}
              {!observations.length && (
                <TableRow>
                  <TableCell colSpan={6}>
                    {loading
                      ? "Загрузка…"
                      : loadError
                        ? "Данные недоступны"
                        : invalidDates
                          ? "Исправьте период"
                          : "Нет сохранённых объявлений за выбранный период."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </JacoSurface>
      <JacoModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="История сбора рекламы"
        maxWidth="lg"
        actions={
          <JacoButton
            tone="secondary"
            onClick={() => setHistoryOpen(false)}
          >
            Закрыть
          </JacoButton>
        }
      >
        <Stack spacing={2}>
          <Typography
            variant="body2"
            color="text.secondary"
          >
            Попытки и задания за выбранный период, город и запрос. Ошибка или CAPTCHA не означают
            отсутствие рекламы.
          </Typography>
          {pollStopped && (
            <Alert severity="info">
              Автообновление остановлено через 5 минут. Нажмите «Обновить», чтобы проверить
              состояние.
            </Alert>
          )}
          <Typography variant="subtitle2">Очередь и ошибки заданий</Typography>
          <TableContainer sx={{ maxHeight: "30dvh", overflow: "auto" }}>
            <Table
              stickyHeader
              size="small"
              aria-label="Задания сбора рекламы"
            >
              <TableHead>
                <TableRow>
                  {[
                    "Поставлено в очередь",
                    "Запрос / город",
                    "Устройство",
                    "Статус",
                    "Диагностика",
                  ].map((label) => (
                    <TableCell key={label}>{label}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {(report?.jobs || []).map((job) => (
                  <TableRow key={job.id}>
                    <TableCell>{stamp(job.queued_at)}</TableCell>
                    <TableCell>
                      {text(job.query)} / {text(job.region_name)}
                    </TableCell>
                    <TableCell>{text(job.device)}</TableCell>
                    <TableCell>{STATUS[job.status] || text(job.status)}</TableCell>
                    <TableCell>{text(job.error_code)}</TableCell>
                  </TableRow>
                ))}
                {report && !report.jobs?.length && (
                  <TableRow>
                    <TableCell colSpan={5}>Нет заданий без завершённого сбора.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="subtitle2">Попытки сбора</Typography>
          <TableContainer sx={{ maxHeight: "30dvh", overflow: "auto" }}>
            <Table
              stickyHeader
              size="small"
              aria-label="Попытки сбора рекламы"
            >
              <TableHead>
                <TableRow>
                  {[
                    "Дата",
                    "Запрос / город",
                    "Источник / устройство",
                    "Статус",
                    "Объявления",
                    "Диагностика",
                  ].map((label) => (
                    <TableCell key={label}>{label}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {(report?.runs || []).map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{stamp(item.collected_at)}</TableCell>
                    <TableCell>
                      {text(item.query)} / {text(item.region_name)}
                      {item.geo_verified !== true && (
                        <Typography
                          variant="caption"
                          display="block"
                        >
                          География не подтверждена
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      {PROVIDERS.find((provider) => provider.id === item.provider)?.name ||
                        text(item.provider)}{" "}
                      / {text(item.device)}
                    </TableCell>
                    <TableCell>
                      {STATUS[item.status] || text(item.status)}
                      {item.status === "captcha" &&
                        item.provider === "browser_import" &&
                        canRun && (
                          <Box>
                            <JacoButton
                              compact
                              tone="secondary"
                              disabled={busy || Boolean(challenge)}
                              onClick={() => openCollector(item)}
                            >
                              Решить CAPTCHA
                            </JacoButton>
                            <Typography
                              variant="caption"
                              display="block"
                            >
                              Новая попытка для этого запроса
                            </Typography>
                          </Box>
                        )}
                    </TableCell>
                    <TableCell>{text(item.ad_count)}</TableCell>
                    <TableCell>{text(item.error_code)}</TableCell>
                  </TableRow>
                ))}
                {report && !report.runs?.length && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      Нет сохранённых попыток для выбранных фильтров.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      </JacoModal>
      <JacoModal
        open={Boolean(draft)}
        onClose={() => {
          if (!busy) setDraft(null);
        }}
        title="Настройки сбора рекламы"
        maxWidth="sm"
        actions={
          <>
            <JacoButton
              tone="secondary"
              disabled={busy}
              onClick={() => setDraft(null)}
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
              <Alert severity="error">
                {saveError}
                <Box>
                  <JacoButton
                    compact
                    tone="secondary"
                    disabled={busy}
                    onClick={() => {
                      setDraft(null);
                      setRefresh((value) => value + 1);
                    }}
                  >
                    Загрузить настройки заново
                  </JacoButton>
                </Box>
              </Alert>
            )}
            <JacoTextInput
              label="Запросы — по одному на строку"
              multiline
              minRows={3}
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
              options={PROVIDERS}
              value={draft.provider}
              disabled={busy}
              onChange={(event) => setDraft({ ...draft, provider: event.target.value })}
            />
            {draft.provider === "browser_import" && (
              <JacoButton
                tone="secondary"
                onClick={downloadCollectorConfig}
              >
                Скачать сохранённую конфигурацию коллектора
              </JacoButton>
            )}
            <Alert severity="info">
              {draft.provider === "browser_import"
                ? "Бесплатный сборщик открывается из вкладки для одного запроса. CAPTCHA решает оператор вручную. Также доступен отдельный CLI-импорт. Неподтверждённая география сохраняется как диагностическое состояние."
                : "Официальные запросы могут тарифицироваться Яндексом. Ручной запуск доступен только при настроенном и включённом API."}
            </Alert>
            <JacoTextInput
              label="Максимум запросов за запуск"
              type="number"
              min={1}
              max={100}
              step={1}
              value={draft.max_requests_per_run}
              disabled={busy}
              onChange={(event) => setDraft({ ...draft, max_requests_per_run: event.target.value })}
            />
            <JacoTextInput
              label="Суточный лимит запросов"
              type="number"
              min={1}
              step={1}
              value={draft.daily_request_limit}
              disabled={busy}
              onChange={(event) => setDraft({ ...draft, daily_request_limit: event.target.value })}
            />
            <Typography
              variant="body2"
              color="text.secondary"
            >
              Расписание отключено. Расходы, показы и клики конкурентов публично недоступны. Отчёт
              использует сохранённые наблюдения; его открытие не запускает сбор или AI.
            </Typography>
          </Stack>
        )}
      </JacoModal>
      <JacoModal
        open={Boolean(collectorDraft)}
        onClose={() => {
          if (!busy) setCollectorDraft(null);
        }}
        title="Открыть бесплатный сборщик"
        maxWidth="sm"
        actions={
          <>
            <JacoButton
              tone="secondary"
              disabled={busy}
              onClick={() => setCollectorDraft(null)}
            >
              Отмена
            </JacoButton>
            <JacoButton
              loading={busy}
              disabled={!canRun || !collectorDraft?.query}
              onClick={startChallenge}
            >
              Открыть
            </JacoButton>
          </>
        }
      >
        {collectorDraft && (
          <Stack spacing={2}>
            <JacoSelect
              label="Сохранённый запрос"
              allowNone={false}
              options={[
                ...new Set(
                  [...(report?.settings?.queries || []), collectorDraft.query].filter(Boolean),
                ),
              ].map((value) => ({ id: value, name: value }))}
              value={collectorDraft.query}
              disabled={busy}
              onChange={(event) =>
                setCollectorDraft({ ...collectorDraft, query: event.target.value })
              }
            />
            <JacoSelect
              label="Город"
              allowNone={false}
              options={REGIONS}
              value={collectorDraft.region_id}
              disabled={busy}
              onChange={(event) =>
                setCollectorDraft({ ...collectorDraft, region_id: Number(event.target.value) })
              }
            />
            <JacoSelect
              label="Устройство"
              allowNone={false}
              options={DEVICES}
              value={collectorDraft.device}
              disabled={busy}
              onChange={(event) =>
                setCollectorDraft({ ...collectorDraft, device: event.target.value })
              }
            />
            <Typography variant="body2">
              При необходимости решите CAPTCHA и нажмите «Продолжить сбор». Объявления появятся в
              отчёте после сохранения.
            </Typography>
          </Stack>
        )}
      </JacoModal>
      {challenge && (
        <CompetitorAdsChallenge
          key={challenge.id}
          api={api}
          onError={onError}
          session={challenge}
          onClose={() => setChallenge(null)}
          onCompleted={(imported) => {
            setReceipt({ ...imported, query: challenge.query, region_id: challenge.region_id });
            setChallenge(null);
            setRefresh((value) => value + 1);
          }}
        />
      )}
      <JacoModal
        open={runOpen}
        onClose={() => {
          if (!busy) setRunOpen(false);
        }}
        title="Запустить официальный сбор?"
        maxWidth="sm"
        actions={
          <>
            <JacoButton
              tone="secondary"
              disabled={busy}
              onClick={() => setRunOpen(false)}
            >
              Отмена
            </JacoButton>
            <JacoButton
              loading={busy}
              disabled={!officialReady || !canRun}
              onClick={run}
            >
              Запустить
            </JacoButton>
          </>
        }
      >
        <Typography>
          Будут использованы сохранённые запросы и города. Лимит запуска:{" "}
          {text(report?.settings?.max_requests_per_run)}, суточный:{" "}
          {text(report?.settings?.daily_request_limit)}. Возможна оплата по тарифу Яндекса.
        </Typography>
      </JacoModal>
      <JacoModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.domain || "Объявление"}
        maxWidth="md"
      >
        {selected && (
          <Stack spacing={1.5}>
            <Typography>
              {stamp(selected.collected_at)} · {text(selected.region_name)} ·{" "}
              {text(selected.device)}
            </Typography>
            <Typography variant="body2">Запрос: {text(selected.query)}</Typography>
            <Typography variant="body2">
              Состояние сбора: {STATUS[selected.run_status] || text(selected.run_status)}.{" "}
              {selected.geo_verified === true
                ? "География подтверждена"
                : "География не подтверждена"}
              .
            </Typography>
            <Typography variant="subtitle2">{text(selected.title)}</Typography>
            <Typography>Цена в объявлении: {priceText(selected.advertised_price)}</Typography>
            <Typography
              variant="body2"
              color="text.secondary"
            >
              {selected.advertised_price
                ? text(selected.advertised_price.context)
                : "Однозначная цена товара в объявлении не найдена. Сумма заказа, скидка и стоимость доставки не считаются ценой товара."}
            </Typography>
            <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {text(selected.text)}
            </Typography>
            <Typography variant="body2">
              Домен: {text(selected.domain)} · Блок: {text(selected.block)} · Позиция:{" "}
              {text(selected.position)}
            </Typography>
            <Typography
              variant="body2"
              sx={{ overflowWrap: "anywhere" }}
            >
              Отображаемый адрес: {text(selected.displayed_url)}
            </Typography>
            <Typography
              variant="body2"
              sx={{ overflowWrap: "anywhere" }}
            >
              Посадочный адрес: {text(selected.landing_url)}
            </Typography>
            <Typography
              variant="body2"
              sx={{ overflowWrap: "anywhere" }}
            >
              Адрес перехода (без перехода): {text(selected.click_url)}
            </Typography>
            <Typography variant="subtitle2">Быстрые ссылки</Typography>
            {(selected.sitelinks || []).map((value, index) => (
              <Typography
                key={index}
                variant="body2"
                sx={{ overflowWrap: "anywhere" }}
              >
                {extensionText(value)}
              </Typography>
            ))}
            {!selected.sitelinks?.length && <Typography variant="body2">Не сохранены</Typography>}
            <Typography variant="subtitle2">Уточнения</Typography>
            {(selected.callouts || []).map((value, index) => (
              <Typography
                key={index}
                variant="body2"
              >
                {extensionText(value)}
              </Typography>
            ))}
            {!selected.callouts?.length && <Typography variant="body2">Не сохранены</Typography>}
            <Typography variant="caption">
              URL показаны текстом: переходы по рекламным отслеживающим ссылкам не выполняются.
            </Typography>
          </Stack>
        )}
      </JacoModal>
    </Stack>
  );
}
