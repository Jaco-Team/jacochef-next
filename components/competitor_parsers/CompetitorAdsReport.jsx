"use client";

import { useRef, useState } from "react";
import dayjs from "dayjs";
import CompetitorAdsHistoryDialog from "./CompetitorAdsHistoryDialog";
import CompetitorAdsSettingsDialog from "./CompetitorAdsSettingsDialog";
import { DEVICES, PROVIDERS, REGIONS, STATUS, text } from "./competitorAdsReportOptions";
import useCompetitorAdsCollector from "./useCompetitorAdsCollector";
import useCompetitorAdsReport from "./useCompetitorAdsReport";
import useCatalogExport from "./useCatalogExport";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CompetitorAdsCollectorDialogs from "./CompetitorAdsCollectorDialogs";
import CompetitorAdsDashboard from "./CompetitorAdsDashboard";
import CompetitorAdPreview from "./CompetitorAdPreview";
import {
  Stack,
  Typography,
  Tooltip,
} from "@mui/material";
import {
  JacoAlert,
  JacoExcelButton,
  JacoButton,
  JacoDatePicker,
  JacoModal,
  JacoIconButton,
  JacoSelect,
} from "@/design-system/shared/ui";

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
  const {
    asOfDate, setAsOfDate, device, setDevice, region, setRegion, query, setQuery, setRefresh,
    report, latestResults, reportKey, loading, loadError, pollStopped,
  } = useCompetitorAdsReport(api);
  const [selected, setSelected] = useState(null);
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsReport, setSettingsReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanProvider, setScanProvider] = useState("yandex_search_api");
  const {
    collectorDraft, setCollectorDraft, challenge, setChallenge, receipt, setReceipt,
    openCollector, startChallenge, completeChallenge,
  } = useCompetitorAdsCollector({
    api, onError, report, canRun, setBusy, setRefresh, onOpen: () => setHistoryOpen(false),
  });
  const openSettings = () => {
    if (canEdit && report?.settings) setSettingsReport(report);
  };
  const reloadSettings = () => {
    setSettingsReport(null);
    setRefresh((value) => value + 1);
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
      <CompetitorAdsHistoryDialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        report={report}
        pollStopped={pollStopped}
        canRun={canRun}
        retryBusy={busy || Boolean(challenge)}
        onRetry={openCollector}
      />
      {settingsReport && (
        <CompetitorAdsSettingsDialog
          initialReport={settingsReport}
          report={report}
          api={api}
          canEdit={canEdit}
          busy={busy}
          setBusy={setBusy}
          onClose={() => setSettingsReport(null)}
          onReload={reloadSettings}
        />
      )}
      <CompetitorAdsCollectorDialogs
        collectorDraft={collectorDraft}
        setCollectorDraft={setCollectorDraft}
        challenge={challenge}
        setChallenge={setChallenge}
        startChallenge={startChallenge}
        completeChallenge={completeChallenge}
        busy={busy}
        canRun={canRun}
        available={capabilities?.browser_collector_available}
        queries={report?.settings?.queries || []}
        api={api}
        onError={onError}
      />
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
