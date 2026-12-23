"use client";

import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { toUnicode } from "punycode/punycode.js";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import {
  IconButton,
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
import CompetitorAdPreview from "./CompetitorAdPreview";
import {
  JacoAlert,
  JacoButton,
  JacoDatePicker,
  JacoModal,
  JacoStatusChip,
  JacoSurface,
  JacoTextAction,
} from "@/design-system/shared/ui";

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
const priceSummary = (value, offers) => {
  if (value && Number.isFinite(value.amount)) return price(value);
  const valid = Array.isArray(offers)
    ? offers.filter(
        (offer) => offer?.currency === "RUB" && Number.isFinite(offer.amount) && offer.amount > 0,
      )
    : [];
  if (!valid.length) return "—";
  const amounts = valid.map((offer) => offer.amount);
  const minimum = Math.min(...amounts);
  const maximum = Math.max(...amounts);
  return minimum === maximum
    ? price({ amount: minimum })
    : `${new Intl.NumberFormat("ru-RU").format(minimum)}–${new Intl.NumberFormat("ru-RU").format(maximum)} ₽`;
};
const advertiser = (row) => {
  const label = row.advertiser_label || row.domain || "Рекламодатель не определён";
  if (!/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i.test(label)) return label;

  return label
    .split(".")
    .map((part) => {
      if (!part.startsWith("xn--")) return part;
      try {
        const decoded = toUnicode(part);
        return /^[\p{Script=Cyrillic}0-9-]+$/u.test(decoded) ? decoded : part;
      } catch {
        return part;
      }
    })
    .join(".");
};
const adTitle = (row) =>
  row.title && !/^товарная галерея$/iu.test(row.title.trim()) ? row.title : "Объявление";
const externalUrl = (row) =>
  row.advertiser_url || row.advertiser_homepage_url || row.click_url || null;
const source = (row) =>
  row.provider === "yandex_search_api"
    ? "Search API"
    : row.provider === "browser_import"
      ? "Ручной браузер"
      : row.source_label || "Источник не указан";
const device = (value) =>
  value === "mobile" ? "Телефон" : value === "desktop" ? "Компьютер" : value;

function History({
  api,
  competitor,
  period: initialPeriod,
  query,
  snapshotOpen,
  onClose,
  onSnapshot,
}) {
  const [period, setPeriod] = useState(initialPeriod);
  const invalidPeriod = period.date_from > period.date_to;
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(null);
  const [retry, setRetry] = useState(0);
  const apiRef = useRef(api);
  apiRef.current = api;
  useEffect(() => {
    if (invalidPeriod) {
      setResult(null);
      setLoading(false);
      return;
    }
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
    invalidPeriod,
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
        <CompetitorAdPreview ad={competitor} />
        {externalUrl(competitor) && (
          <JacoButton
            component="a"
            href={externalUrl(competitor)}
            target="_blank"
            rel="noopener noreferrer"
            tone="secondary"
          >
            {competitor.advertiser_url || competitor.advertiser_homepage_url
              ? "Сайт рекламодателя"
              : "Открыть объявление через переход Яндекса"}
          </JacoButton>
        )}
        <Typography variant="subtitle2">История объявлений</Typography>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.5}
        >
          <JacoDatePicker
            label="Дата с"
            value={period.date_from}
            onChange={(value) => {
              if (value?.isValid())
                setPeriod((current) => ({ ...current, date_from: value.format("YYYY-MM-DD") }));
            }}
          />
          <JacoDatePicker
            label="Дата по"
            value={period.date_to}
            onChange={(value) => {
              if (value?.isValid())
                setPeriod((current) => ({ ...current, date_to: value.format("YYYY-MM-DD") }));
            }}
          />
        </Stack>
        {invalidPeriod && (
          <JacoAlert severity="warning">Дата начала должна быть не позже даты окончания.</JacoAlert>
        )}
        <Stack
          direction="row"
          spacing={0.5}
          sx={{ alignItems: "center" }}
        >
          <Typography
            variant="body2"
            color="text.secondary"
          >
            {competitor.region_name} · {device(competitor.device)} · {date(period.date_from)}–
            {date(period.date_to)} · UTC
          </Typography>
          {result && (
            <Tooltip
              describeChild
              title="Снимки содержат сохранённые тексты и цены. Пропуск даты не означает остановку рекламы; цена может отсутствовать. История ограничена выбранным периодом."
            >
              <IconButton
                size="small"
                aria-label="О снимках объявлений"
              >
                <InfoOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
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
                        onClick={() => {
                          if (row.snapshots.length === 1) {
                            setVersion(null);
                            onSnapshot(row.snapshots[0]);
                          } else {
                            setVersion(row);
                          }
                        }}
                      >
                        {row.snapshots.length === 1 ? "Снимок" : `Снимки · ${row.observations}`}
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
      </Stack>
    </JacoModal>
  );
}

export default function CompetitorAdsDashboard({
  dashboard,
  latestResults,
  loading,
  api,
  query,
  filterKey,
  snapshotOpen,
  onSnapshot,
}) {
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    setSelected(null);
  }, [filterKey]);
  if (!latestResults || !Array.isArray(latestResults.rows)) {
    return (
      <JacoSurface sx={{ p: 2 }}>
        <Typography role="status">
          {loading ? "Загрузка…" : "Сохранённые объявления недоступны. Обновите отчёт."}
        </Typography>
      </JacoSurface>
    );
  }
  const rows = latestResults.rows;
  const counts = latestResults.counts || {};
  const period = dashboard?.period || {
    date_from: latestResults.as_of_date,
    date_to: latestResults.as_of_date,
  };
  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        sx={{ flexWrap: "wrap", gap: 1 }}
      >
        <JacoStatusChip
          label={`Конкуренты · ${counts.competitors ?? "—"}`}
          tone="neutral"
          variant="soft"
        />
        <JacoStatusChip
          label={`Объявления · ${counts.ads ?? "—"}`}
          tone="neutral"
          variant="soft"
        />
        <JacoStatusChip
          label={`С ценой · ${counts.priced_ads ?? "—"}`}
          tone="neutral"
          variant="soft"
        />
      </Stack>
      {latestResults.truncated && (
        <JacoAlert severity="warning">
          Показана часть объявлений. Уточните город, устройство или запрос.
        </JacoAlert>
      )}
      <JacoSurface>
        <TableContainer sx={{ maxHeight: "60dvh", overflow: "auto" }}>
          <Table
            size="small"
            stickyHeader
            aria-label="Последние сохранённые объявления конкурентов"
            sx={{ "& .MuiTableCell-root": { verticalAlign: "middle", py: 1.5 } }}
          >
            <TableHead>
              <TableRow>
                {[
                  "Конкурент",
                  "Объявление",
                  "Цена",
                  "Поисковый запрос",
                  "Регион поиска / устройство",
                  "Формат",
                  "Источник",
                  "Последний",
                ].map((label) => (
                  <TableCell
                    key={label}
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    {label === "Последний" ? (
                      <Tooltip title="Дата и время сохранённого снимка, UTC">
                        <span>{label}</span>
                      </Tooltip>
                    ) : (
                      label
                    )}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.id}
                  hover
                >
                  <TableCell>
                    <JacoTextAction onClick={() => setSelected(row)}>
                      {advertiser(row)}
                    </JacoTextAction>
                  </TableCell>
                  <TableCell sx={{ minWidth: 240, maxWidth: 360, overflowWrap: "anywhere" }}>
                    <JacoTextAction
                      onClick={() => setSelected(row)}
                      sx={{ color: "text.primary", fontWeight: 400 }}
                    >
                      {adTitle(row)}
                    </JacoTextAction>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    {priceSummary(row.advertised_price, row.advertised_offers)}
                  </TableCell>
                  <TableCell sx={{ minWidth: 160 }}>{row.query || "—"}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    <Stack spacing={0.25}>
                      <Typography variant="body2">{row.region_name || "—"}</Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                      >
                        {device(row.device)}
                      </Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>{row.format_label || "Нераспознанный"}</TableCell>
                  <TableCell>
                    <JacoStatusChip
                      label={source(row)}
                      tone="neutral"
                      variant="soft"
                    />
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    <Stack
                      spacing={0.5}
                      sx={{ alignItems: "flex-start" }}
                    >
                      <Tooltip title="Время снимка в UTC">
                        <Typography variant="body2">{timestamp(row.collected_at)}</Typography>
                      </Tooltip>
                      {row.is_stale && (
                        <JacoStatusChip
                          label={`Снимок от ${date(row.collected_at)}`}
                          tone="warning"
                          variant="soft"
                        />
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
              {!rows.length && (
                <TableRow>
                  <TableCell colSpan={8}>
                    Нет сохранённых объявлений по выбранным фильтрам.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </JacoSurface>
      {selected && (
        <History
          key={selected.id}
          api={api}
          competitor={{ ...selected, unknown_observation_id: selected.domain ? null : selected.id }}
          period={{
            date_from:
              selected.collected_at?.slice(0, 10) < period.date_from
                ? selected.collected_at.slice(0, 10)
                : period.date_from,
            date_to: latestResults.as_of_date,
          }}
          query={selected.query || query}
          snapshotOpen={snapshotOpen}
          onClose={() => setSelected(null)}
          onSnapshot={onSnapshot}
        />
      )}
    </Stack>
  );
}
