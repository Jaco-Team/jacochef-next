"use client";

import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import useCatalogExport from "./useCatalogExport";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CompetitorAdsChallenge from "./CompetitorAdsChallenge";
import CompetitorAdsDashboard from "./CompetitorAdsDashboard";
import CompetitorAdPreview from "./CompetitorAdPreview";
import {
  Box,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Tooltip,
} from "@mui/material";
import {
  JacoAlert,
  JacoExcelButton,
  JacoAutocomplete,
  JacoButton,
  JacoDatePicker,
  JacoModal,
  JacoIconButton,
  JacoSelect,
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
  { id: "yandex_search_api", name: "Yandex Search API (по тарифу Яндекса)" },
  { id: "browser_import", name: "Ручной браузер (экспериментальный)" },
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
const queryCount = (value) =>
  new Set(
    String(value || "")
      .split("\n")
      .map((query) => query.trim())
      .filter(Boolean),
  ).size;

export default function CompetitorAdsReport({
  api,
  onError,
  canEdit = false,
  canRun = false,
  canExport = false,
}) {
  const apiRef = useRef(api);
  const errorRef = useRef(onError);
  apiRef.current = api;
  errorRef.current = onError;
  const { exportCatalog, exporting, exportError } = useCatalogExport(api);
  const [asOfDate, setAsOfDate] = useState(null);
  const [device, setDevice] = useState("");
  const [region, setRegion] = useState("");
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [report, setReport] = useState(null);
  const [reportFilterKey, setReportFilterKey] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [pollStopped, setPollStopped] = useState(false);
  const [selected, setSelected] = useState(null);
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [expectedVersion, setExpectedVersion] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [busy, setBusy] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanProvider, setScanProvider] = useState("yandex_search_api");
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
    if (
      !canRun ||
      !report?.capabilities?.browser_collector_available ||
      !settings ||
      startingChallenge.current ||
      challenge
    )
      return;
    setHistoryOpen(false);
    setCollectorDraft({
      query: attempt?.query || settings.queries?.[0] || "",
      region_id: Number(attempt?.region_id || settings.regions?.[0] || 51),
      device: attempt?.device || settings.devices?.[0] || "desktop",
    });
  };
  const startChallenge = async () => {
    if (
      !canRun ||
      !report?.capabilities?.browser_collector_available ||
      startingChallenge.current ||
      !collectorDraft?.query
    )
      return;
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
  const reportKey = JSON.stringify([asOfDate, region, device, query, refresh]);
  const latestResults = reportFilterKey === reportKey ? report?.latest_results : null;

  useEffect(() => {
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
          as_of_date: asOfDate || undefined,
          device: device || undefined,
          region_id: region ? Number(region) : undefined,
          query: query || undefined,
        });
        if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось загрузить рекламу");
        if (!active) return;
        setReport(res);
        setReportFilterKey(reportKey);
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
        if (active) {
          setReport(null);
          setReportFilterKey(null);
          setLoadError(error.message || "Не удалось загрузить рекламу");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [asOfDate, region, device, query, refresh, reportKey]);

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
      provider:
        report.settings.provider === "browser_import" &&
        !report.capabilities?.browser_collector_available
          ? "yandex_search_api"
          : report.settings.provider,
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
    if (!officialReady || !canRun || activeRun) return;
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
    setAsOfDate(to);
    setDevice("");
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
          label="На дату"
          value={asOfDate || latestResults?.as_of_date || null}
          maxDate={dayjs()}
          clearable
          onChange={(value) => {
            if (!value || value.isValid()) setAsOfDate(value ? value.format("YYYY-MM-DD") : null);
          }}
        />
        <JacoSelect
          label="Город"
          options={REGIONS}
          value={region || "none"}
          noneLabel="Все города"
          onChange={(event) => {
            setRegion(event.target.value === "none" ? "" : event.target.value);
            setQuery("");
          }}
        />
        <JacoSelect
          label="Устройство"
          options={DEVICES}
          value={device || "none"}
          noneLabel="Все устройства"
          onChange={(event) => {
            setDevice(event.target.value === "none" ? "" : event.target.value);
            setQuery("");
          }}
        />
        <JacoSelect
          label="Поисковый запрос"
          options={(latestResults?.query_options || (query ? [query] : [])).map((value) => ({
            id: value,
            name: value,
          }))}
          value={query || "none"}
          noneLabel="Все запросы"
          disabled={loading}
          onChange={(event) => setQuery(event.target.value === "none" ? "" : event.target.value)}
        />
      </Stack>
      <Stack
        direction="row"
        sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}
      >
        <Tooltip title="Обновить">
          <JacoIconButton
            aria-label="Обновить"
            disabled={loading}
            onClick={() => setRefresh((value) => value + 1)}
          >
            <RefreshRoundedIcon />
          </JacoIconButton>
        </Tooltip>
        {canExport && (
          <JacoExcelButton
            loading={exporting}
            disabled={loading || !latestResults?.rows?.length}
            label="Выгрузить рекламу по фильтрам"
            onClick={() =>
              exportCatalog(
                "export_ads",
                {
                  as_of_date: latestResults.as_of_date,
                  device: device || undefined,
                  region_id: region ? Number(region) : undefined,
                  query: query || undefined,
                },
                `competitor_ads_${latestResults.as_of_date}.xlsx`,
              )
            }
          />
        )}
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
        <Tooltip title="Как читать отчёт">
          <JacoIconButton
            aria-label="Как читать отчёт"
            onClick={() => setHelpOpen(true)}
          >
            <InfoOutlinedIcon fontSize="small" />
          </JacoIconButton>
        </Tooltip>
        {report?.settings && (
          <JacoButton
            disabled={!canRun || busy || activeRun || loading || Boolean(challenge)}
            onClick={() => {
              setScanProvider(
                report.settings.provider === "browser_import" &&
                  capabilities?.browser_collector_available
                  ? "browser_import"
                  : "yandex_search_api",
              );
              setScanOpen(true);
            }}
          >
            Собрать рекламу
          </JacoButton>
        )}
      </Stack>
      {exportError && <JacoAlert severity="error">{exportError}</JacoAlert>}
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
      {loadError && <JacoAlert severity="error">{loadError}</JacoAlert>}
      <CompetitorAdsDashboard
        dashboard={report?.dashboard}
        latestResults={latestResults}
        loading={loading}
        api={api}
        query={query}
        filterKey={reportKey}
        onHistory={() => setHistoryOpen(true)}
        snapshotOpen={Boolean(selected)}
        onSnapshot={setSelected}
      />
      <JacoModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Как читать отчёт"
        maxWidth="sm"
        actions={
          <JacoButton
            tone="secondary"
            onClick={() => setHelpOpen(false)}
          >
            Закрыть
          </JacoButton>
        }
      >
        <Stack spacing={2}>
          <Typography variant="body2">
            Таблица показывает последние сохранённые объявления на выбранную дату для каждого
            запроса, города и устройства. Фильтры открывают сохранённые данные и не запускают сбор.
          </Typography>
          <Typography variant="body2">
            Откройте конкурента, чтобы сравнить версии объявлений и цены на даты сохранённых
            снимков. В таблице показан последний замеченный оффер; это не средняя цена каталога.
            Минимальная сумма заказа, скидки и доставка не считаются ценой товара.
          </Typography>
          <Typography variant="body2">
            Для регулярного сбора рекомендуем официальный Yandex Search API с HTML-ответом. До
            включения нужны рабочий ключ, проверка реальной выдачи и лимиты расходов. Настроенный
            ключ сам по себе не подтверждает доступ к API.
          </Typography>
          <Typography variant="body2">
            Ручной браузер — экспериментальный резерв: CAPTCHA решает оператор. Он не гарантирует
            автономный сбор. Доступность страниц, география и полнота наблюдений требуют проверки;
            статусы и ошибки доступны в истории сбора.
          </Typography>
          <Typography variant="body2">
            Предпросмотр восстановлен по сохранённым данным; расположение элементов может отличаться
            от выдачи Яндекса. Снимок содержит сохранённый текст объявления, цены и дополнительные
            поля. Архив полных HTML-страниц и изображений экрана пока не ведётся. История начинается
            с наших наблюдений; прошлые кампании не восстанавливаются.
          </Typography>
          <Typography variant="body2">
            Расходы, клики, реальные показы и эффективность конкурентов здесь неизвестны. Даты шкалы
            относятся к UTC; открытие отчёта не запускает сбор или AI.
          </Typography>
        </Stack>
      </JacoModal>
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
            <JacoAlert severity="info">
              Автообновление остановлено через 5 минут. Нажмите «Обновить», чтобы проверить
              состояние.
            </JacoAlert>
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
                        capabilities?.browser_collector_available &&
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
              <JacoAlert severity="error">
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
              </JacoAlert>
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
              {queryCount(draft.queries)} запроса × {draft.regions.length} города ×{" "}
              {draft.devices.length} устройства ={" "}
              {queryCount(draft.queries) * draft.regions.length * draft.devices.length} поисковых
              выдач.
            </Typography>
            {draft.provider === "yandex_search_api" &&
              queryCount(draft.queries) * draft.regions.length * draft.devices.length >
                Number(draft.max_requests_per_run) && (
                <JacoAlert severity="warning">
                  Лимит за запуск охватывает только {draft.max_requests_per_run} из{" "}
                  {queryCount(draft.queries) * draft.regions.length * draft.devices.length} выдач.
                  Увеличьте его для полного сбора.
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
        title="Ручной сбор рекламы"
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
              disabled={
                !canRun || !capabilities?.browser_collector_available || !collectorDraft?.query
              }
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
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        title="Собрать рекламу"
        maxWidth="sm"
        actions={
          <>
            <JacoButton
              tone="secondary"
              onClick={() => setScanOpen(false)}
            >
              Отмена
            </JacoButton>
            <JacoButton
              onClick={() => {
                setScanOpen(false);
                if (scanProvider === "browser_import") openCollector();
                else setRunOpen(true);
              }}
            >
              Продолжить
            </JacoButton>
          </>
        }
      >
        <Stack spacing={2}>
          <JacoSelect
            label="Источник нового сбора"
            allowNone={false}
            options={PROVIDERS.filter(
              (provider) =>
                provider.id !== "browser_import" || capabilities?.browser_collector_available,
            )}
            value={scanProvider}
            onChange={(event) => setScanProvider(event.target.value)}
          />
          <Typography variant="body2">
            {scanProvider === "browser_import"
              ? "Ручной запуск: на следующем шаге выберите запрос, город и устройство. CAPTCHA решает оператор."
              : "Search API: запуск по сохранённым запросам, городам и устройствам. Возможна оплата по тарифу Яндекса; параметры доступны в настройках."}
          </Typography>
        </Stack>
      </JacoModal>
      <JacoModal
        open={runOpen}
        onClose={() => {
          if (!busy) setRunOpen(false);
        }}
        title={officialReady ? "Запустить официальный сбор?" : "Подключить сбор рекламы"}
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
            {officialReady ? (
              <JacoButton
                loading={busy}
                disabled={!canRun}
                onClick={run}
              >
                Запустить
              </JacoButton>
            ) : (
              <JacoButton
                disabled={!canEdit || busy}
                onClick={() => {
                  setRunOpen(false);
                  openSettings();
                }}
              >
                Настройки
              </JacoButton>
            )}
          </>
        }
      >
        {officialReady ? (
          <Typography>
            Будут использованы сохранённые запросы и города. Лимит запуска:{" "}
            {text(report?.settings?.max_requests_per_run)}, суточный:{" "}
            {text(report?.settings?.daily_request_limit)}. Возможна оплата по тарифу Яндекса.
          </Typography>
        ) : (
          <Stack spacing={2}>
            {!capabilities?.search_api_configured && (
              <Typography>
                Ключ Search API не настроен. Администратору нужно добавить YANDEX_SEARCH_API_KEY в
                конфигурацию backend.
              </Typography>
            )}
            {!capabilities?.search_api_enabled && (
              <Typography>
                Сбор через Search API выключен. Администратору нужно включить
                COMPETITOR_ADS_SEARCH_API_ENABLED в конфигурации backend.
              </Typography>
            )}
            {report?.settings?.provider !== "yandex_search_api" && (
              <Typography>
                В настройках выберите источник «Yandex Search API» и сохраните запросы и города.
              </Typography>
            )}
            {!canEdit && (
              <Typography>Для изменения настроек обратитесь к администратору модуля.</Typography>
            )}
          </Stack>
        )}
      </JacoModal>
      <JacoModal
        open={Boolean(selected) && !diagnosticOpen}
        onClose={() => {
          setSelected(null);
          setDiagnosticOpen(false);
        }}
        title={selected?.domain || "Объявление"}
        maxWidth="md"
        actions={
          <JacoButton
            compact
            tone="secondary"
            onClick={() => setDiagnosticOpen(true)}
          >
            Диагностика
          </JacoButton>
        }
      >
        <CompetitorAdPreview ad={selected} />
      </JacoModal>
      <JacoModal
        open={diagnosticOpen && Boolean(selected)}
        onClose={() => setDiagnosticOpen(false)}
        title="Диагностика наблюдения"
        maxWidth="sm"
        actions={
          <JacoButton
            tone="secondary"
            onClick={() => setDiagnosticOpen(false)}
          >
            Закрыть
          </JacoButton>
        }
      >
        {selected && (
          <Stack spacing={1.5}>
            <Typography variant="body2">Запрос: {text(selected.query)}</Typography>
            <Typography variant="body2">
              Сбор: {STATUS[selected.run_status] || "Статус неизвестен"}
            </Typography>
            <Typography variant="body2">
              {selected.geo_verified === true
                ? "География подтверждена"
                : "География не подтверждена"}
            </Typography>
            <Typography variant="body2">
              Блок: {text(selected.block)} · Позиция: {text(selected.position)}
            </Typography>
            <Typography variant="body2">
              Снимок №{selected.id} · Запуск №{selected.run_id}
            </Typography>
          </Stack>
        )}
      </JacoModal>
    </Stack>
  );
}
