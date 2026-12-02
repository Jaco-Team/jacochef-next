"use client";

import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Box,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import { JacoAlert, JacoButton, JacoModal, JacoSurface } from "@/design-system/shared/ui";

const date = (value) =>
  value && dayjs(value).isValid() ? dayjs(String(value).slice(0, 10)).format("DD.MM.YYYY") : "—";
const timestamp = (value) =>
  value && dayjs(value).isValid()
    ? new Intl.DateTimeFormat("ru-RU", {
        timeZone: "UTC",
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";
const price = (value) =>
  value && Number.isFinite(value.amount)
    ? `${value.is_from ? "от " : ""}${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value.amount)} ₽`
    : "—";
const offerCount = (count) => {
  const mod100 = count % 100;
  const mod10 = count % 10;
  const word =
    mod100 >= 11 && mod100 <= 14
      ? "предложений"
      : mod10 === 1
        ? "предложение"
        : mod10 >= 2 && mod10 <= 4
          ? "предложения"
          : "предложений";
  return `${count} ${word}`;
};
const priceSummary = (value, offers) => {
  if (value && Number.isFinite(value.amount)) return price(value);
  const valid = Array.isArray(offers)
    ? offers.filter(
        (offer) => offer?.currency === "RUB" && Number.isFinite(offer.amount) && offer.amount > 0,
      )
    : [];
  return valid.length > 1 ? offerCount(valid.length) : valid.length === 1 ? price(valid[0]) : "—";
};
const advertiser = (row) =>
  row.domain ||
  (Array.isArray(row.latest_offers) &&
  row.latest_offers.some((offer) => offer.source === "product_gallery")
    ? "Товарная галерея"
    : "Рекламный блок без домена");
const device = (value) =>
  value === "mobile" ? "Телефон" : value === "desktop" ? "Компьютер" : value;

function History({ api, competitor, period, query, snapshotOpen, onClose, onSnapshot }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(null);
  const [retry, setRetry] = useState(0);
  const apiRef = useRef(api);
  apiRef.current = api;
  useEffect(() => {
    let active = true;
    const abort = new AbortController();
    setLoading(true);
    setResult(null);
    setVersion(null);
    setError("");
    const load = async () => {
      try {
        const res = await apiRef.current(
          "get_ads_competitor_history",
          {
            date_from: period.date_from,
            date_to: period.date_to,
            query: query || undefined,
            region_id: competitor.region_id,
            device: competitor.device,
            ...(competitor.domain
              ? { domain: competitor.domain }
              : { unknown_observation_id: competitor.unknown_observation_id }),
          },
          { signal: abort.signal },
        );
        if (!active || abort.signal.aborted) return;
        if (!res?.st || !Array.isArray(res.versions))
          throw new Error(res?.message || res?.text || "Не удалось загрузить историю");
        setResult(res);
      } catch (failure) {
        if (active && !abort.signal.aborted)
          setError(
            failure?.response?.data?.message || failure.message || "Не удалось загрузить историю",
          );
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
      abort.abort();
    };
  }, [
    competitor.key,
    competitor.domain,
    competitor.unknown_observation_id,
    competitor.region_id,
    competitor.device,
    period.date_from,
    period.date_to,
    query,
    retry,
  ]);

  return (
    <JacoModal
      open={!snapshotOpen}
      onClose={onClose}
      title={advertiser(competitor)}
      maxWidth="lg"
      actions={
        <JacoButton
          tone="secondary"
          onClick={onClose}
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
          {competitor.region_name} · {device(competitor.device)} · {date(period.date_from)}–
          {date(period.date_to)} · UTC
        </Typography>
        {loading && <Typography role="status">Загрузка истории…</Typography>}
        {error && (
          <JacoAlert
            severity="error"
            action={
              <JacoButton
                compact
                tone="secondary"
                onClick={() => setRetry((value) => value + 1)}
              >
                Повторить
              </JacoButton>
            }
          >
            {error}
          </JacoAlert>
        )}
        {result?.truncated && (
          <JacoAlert severity="warning">
            Показаны последние {result.scanned_observations} из {result.total_observations}{" "}
            наблюдений. Сузьте период.
          </JacoAlert>
        )}
        {!loading && !error && result && !result.versions.length && (
          <Typography>Нет сохранённых наблюдений в выбранном срезе.</Typography>
        )}
        {result?.versions?.length > 0 && (
          <TableContainer sx={{ maxHeight: version ? "27dvh" : "50dvh", overflow: "auto" }}>
            <Table
              size="small"
              stickyHeader
              aria-label="Версии объявлений конкурента"
            >
              <TableHead>
                <TableRow>
                  {[
                    "Версия объявления",
                    "Впервые в периоде",
                    "Последний раз",
                    "Дней замечено",
                    "Цена последнего снимка",
                    "",
                  ].map((label, index) => (
                    <TableCell key={index}>{label}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {result.versions.map((row) => (
                  <TableRow
                    key={row.key}
                    hover
                    selected={version?.key === row.key}
                  >
                    <TableCell sx={{ minWidth: 240, overflowWrap: "anywhere" }}>
                      {row.title || "—"}
                    </TableCell>
                    <TableCell>{date(row.first_seen)}</TableCell>
                    <TableCell>{date(row.last_seen)}</TableCell>
                    <TableCell>{Array.isArray(row.days) ? row.days.length : "—"}</TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {priceSummary(row.latest_price, row.latest_offers)}
                    </TableCell>
                    <TableCell>
                      <JacoButton
                        compact
                        tone="secondary"
                        onClick={() => setVersion(row)}
                      >
                        Снимки · {row.observations}
                      </JacoButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {version && (
          <Stack spacing={1}>
            <Typography variant="subtitle2">Сохранённые снимки: {version.title}</Typography>
            <TableContainer sx={{ maxHeight: "30dvh", overflow: "auto" }}>
              <Table
                size="small"
                stickyHeader
                aria-label="Снимки объявления и цены"
              >
                <TableHead>
                  <TableRow>
                    {["Дата и время, UTC", "Запрос", "Цена в объявлении", ""].map(
                      (label, index) => (
                        <TableCell key={index}>{label}</TableCell>
                      ),
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(version.snapshots || []).map((snapshot) => (
                    <TableRow
                      key={snapshot.id}
                      hover
                    >
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        {timestamp(snapshot.collected_at)}
                      </TableCell>
                      <TableCell>{snapshot.query || "—"}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        {priceSummary(snapshot.advertised_price, snapshot.advertised_offers)}
                      </TableCell>
                      <TableCell>
                        <JacoButton
                          compact
                          tone="secondary"
                          onClick={() => onSnapshot(snapshot)}
                        >
                          Открыть
                        </JacoButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        )}
        {result && (
          <Typography
            variant="caption"
            color="text.secondary"
          >
            Снимки содержат сохранённые тексты и цены. Пропуск даты не означает остановку рекламы;
            цена может отсутствовать. История ограничена выбранным периодом.
          </Typography>
        )}
      </Stack>
    </JacoModal>
  );
}

export default function CompetitorAdsDashboard({
  dashboard,
  loading,
  api,
  query,
  filterKey,
  snapshotOpen,
  onHistory,
  onSnapshot,
}) {
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    setSelected(null);
  }, [dashboard?.period?.date_from, dashboard?.period?.date_to, query, filterKey]);
  if (!dashboard || !Array.isArray(dashboard.competitors) || !dashboard.period) {
    return (
      <JacoSurface sx={{ p: 2 }}>
        <Typography role="status">
          {loading ? "Загрузка…" : "История рекламы недоступна. Обновите отчёт."}
        </Typography>
      </JacoSurface>
    );
  }
  const rows = dashboard.competitors;
  const days = Array.isArray(dashboard.days) ? dashboard.days : [];
  const versions = rows.reduce(
    (total, row) => total + (Number.isInteger(row.creative_count) ? row.creative_count : 0),
    0,
  );
  const coverage = dashboard.coverage || {};
  const knownAdvertisers = rows.filter((row) => Boolean(row.domain)).length;
  const unknownBlocks = rows.length - knownAdvertisers;
  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
      >
        {[
          ["Рекламодателей / срезов", knownAdvertisers],
          ["Версий объявлений", versions],
          ["Наблюдений", dashboard.scanned_observations],
        ].map(([label, value]) => (
          <JacoSurface
            key={label}
            sx={{ p: 2, flex: 1 }}
          >
            <Typography
              variant="caption"
              color="text.secondary"
            >
              {label}
            </Typography>
            <Typography variant="h5">{value}</Typography>
            {label === "Рекламодателей / срезов" && unknownBlocks > 0 && (
              <Typography
                variant="caption"
                color="text.secondary"
              >
                Блоков без домена: {unknownBlocks}
              </Typography>
            )}
          </JacoSurface>
        ))}
        <JacoSurface sx={{ p: 2, flex: 1 }}>
          <Typography
            variant="caption"
            color="text.secondary"
          >
            Сборов с объявлениями / попыток
          </Typography>
          <Box>
            <JacoButton
              compact
              tone="secondary"
              onClick={onHistory}
            >
              {coverage.with_ads ?? "—"} / {coverage.attempts ?? "—"}
            </JacoButton>
          </Box>
        </JacoSurface>
      </Stack>
      {dashboard.truncated && (
        <JacoAlert severity="warning">
          История ограничена {dashboard.scanned_observations} из {dashboard.total_observations}{" "}
          наблюдений. Счётчики и временная шкала относятся к показанной части. Сузьте период.
        </JacoAlert>
      )}
      <JacoSurface>
        <TableContainer sx={{ maxHeight: "50dvh", overflow: "auto" }}>
          <Table
            size="small"
            stickyHeader
            aria-label="История наблюдений рекламы конкурентов по дням"
          >
            <TableHead>
              <TableRow>
                {[
                  "Конкурент",
                  "Город / устройство",
                  "Последний замеченный оффер",
                  "Цена в нём",
                  "Последний раз",
                  "Версий",
                ].map((label) => (
                  <TableCell
                    key={label}
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    {label}
                  </TableCell>
                ))}
                {days.map((day) => (
                  <Tooltip
                    key={day.date}
                    title={`${date(day.date)} UTC · попыток сбора: ${day.attempts} · с рекламой: ${day.with_ads}`}
                  >
                    <TableCell
                      align="center"
                      sx={{ p: 1, whiteSpace: "nowrap" }}
                    >
                      {dayjs(day.date).format("DD.MM")}
                    </TableCell>
                  </Tooltip>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => {
                const timeline = new Map((row.timeline || []).map((point) => [point.date, point]));
                return (
                  <TableRow
                    key={row.key}
                    hover
                  >
                    <TableCell sx={{ minWidth: 200, maxWidth: 300, overflowWrap: "anywhere" }}>
                      <JacoButton
                        compact
                        tone="secondary"
                        sx={{ whiteSpace: "normal", textAlign: "left", overflowWrap: "anywhere" }}
                        onClick={() => setSelected(row)}
                      >
                        {advertiser(row)}
                      </JacoButton>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      <Stack spacing={0.25}>
                        <Box>{row.region_name}</Box>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                        >
                          {device(row.device)}
                        </Typography>
                      </Stack>
                    </TableCell>
                    <TableCell sx={{ minWidth: 240, maxWidth: 420, overflowWrap: "anywhere" }}>
                      {row.latest_title || "—"}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {priceSummary(row.latest_price, row.latest_offers)}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{date(row.last_seen)}</TableCell>
                    <TableCell>{row.creative_count}</TableCell>
                    {days.map((day) => {
                      const point = timeline.get(day.date);
                      const label = point
                        ? `${date(day.date)}: наблюдений ${point.observations}, версий ${point.creative_count}`
                        : `${date(day.date)}: нет наблюдения, активность неизвестна`;
                      return (
                        <TableCell
                          key={day.date}
                          align="center"
                          sx={{ p: 0.5 }}
                        >
                          <Tooltip title={label}>
                            <Box
                              component="button"
                              type="button"
                              aria-label={`${advertiser(row)}, ${label}`}
                              onClick={() => setSelected(row)}
                              sx={{
                                cursor: "pointer",
                                minWidth: 32,
                                minHeight: 32,
                                border: 0,
                                borderRadius: 1,
                                bgcolor: point ? "primary.main" : "action.hover",
                                color: point ? "primary.contrastText" : "text.secondary",
                                font: "inherit",
                                "&:focus-visible": {
                                  outline: "2px solid",
                                  outlineColor: "primary.main",
                                  outlineOffset: 2,
                                },
                              }}
                            >
                              {point ? point.observations : "—"}
                            </Box>
                          </Tooltip>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
              {!rows.length && (
                <TableRow>
                  <TableCell colSpan={6 + days.length}>
                    {loading
                      ? "Загрузка…"
                      : "За выбранный период нет сохранённых наблюдений рекламы."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </JacoSurface>
      {selected && (
        <History
          api={api}
          competitor={selected}
          period={dashboard.period}
          query={query}
          snapshotOpen={snapshotOpen}
          onClose={() => setSelected(null)}
          onSnapshot={onSnapshot}
        />
      )}
    </Stack>
  );
}
