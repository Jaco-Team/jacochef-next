"use client";

import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import CompetitorPriceHistory from "./CompetitorPriceHistory";
import {
  JacoAutocomplete,
  JacoButton,
  JacoDatePicker,
  JacoModal,
  JacoSearchField,
  JacoSelect,
  JacoSurface,
  JacoStatusChip,
  JacoTextInput,
  JacoTextAction,
  uiTableColors,
} from "@/design-system/shared/ui";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  CircularProgress,
  FormControlLabel,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";

const ALL_CATEGORIES = { id: "__ALL__", name: "Все категории" };

const decisionLabel = (decision) => {
  if (decision === "match") return "Возможный аналог";
  if (decision === "different") return "AI считает товары разными — проверьте вручную";
  return "Нужна проверка";
};

export default function CompetitorPriceReport({ api, onError }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [cities, setCities] = useState([]);
  const [cityId, setCityId] = useState("");
  const [snapshotDate, setSnapshotDate] = useState(() => dayjs().format("YYYY-MM-DD"));
  const [selectedRow, setSelectedRow] = useState(null);
  const [historyOffer, setHistoryOffer] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [rows, setRows] = useState([]);
  const [sourceSnapshots, setSourceSnapshots] = useState([]);
  const [coverage, setCoverage] = useState(null);
  const [matchSources, setMatchSources] = useState([]);
  const [matchBudget, setMatchBudget] = useState(20);
  const [matchNotice, setMatchNotice] = useState("");
  const [matchPreview, setMatchPreview] = useState(null);
  const [category, setCategory] = useState([]);
  const [competitors, setCompetitors] = useState([]);
  const [sort, setSort] = useState({ field: "name", direction: "asc" });
  const [search, setSearch] = useState("");
  const [showUnmatched, setShowUnmatched] = useState(false);
  const categories = useMemo(
    () =>
      [...new Set(rows.map((row) => row.item.category).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "ru"))
        .map((name) => ({ id: name, name })),
    [rows],
  );
  const competitorOptions = useMemo(
    () =>
      [
        ...new Map(
          rows
            .flatMap((row) => row.offers || [])
            .filter((offer) => offer.source_code)
            .map((offer) => [offer.source_code, { id: offer.source_code, name: offer.source }]),
        ).values(),
      ].sort((a, b) => a.name.localeCompare(b.name, "ru")),
    [rows],
  );
  const filteredRows = useMemo(() => {
    if (!competitors.length) return rows;
    const codes = new Set(competitors.map((competitor) => competitor.id));
    return rows.map((row) => {
      const offers = (row.offers || []).filter((offer) => codes.has(offer.source_code));
      const prices = offers
        .filter((offer) => offer.included_in_summary)
        .map((offer) => Number(offer.price));
      return {
        ...row,
        offers,
        count: prices.length,
        offer_count: offers.length,
        min: prices.length ? Math.min(...prices) : null,
        max: prices.length ? Math.max(...prices) : null,
        average: prices.length
          ? Math.round((prices.reduce((total, price) => total + price, 0) * 100) / prices.length) /
            100
          : null,
      };
    });
  }, [rows, competitors]);
  const visibleRows = useMemo(() => {
    const value = (row) =>
      ({
        name: row.item.name,
        category: row.item.category,
        weight: row.item.weight,
        jaco_price: row.jaco_price,
        min: row.min,
        average: row.average,
        max: row.max,
        delta: row.jaco_price != null && row.average != null ? row.jaco_price - row.average : null,
        count: row.count,
        snapshot_date: (row.offers || [])
          .filter((offer) => offer.included_in_summary)
          .map((offer) => offer.snapshot_date)
          .sort()
          .at(-1),
      })[sort.field];
    const allSelected =
      category.length === categories.length &&
      categories.every((option) => category.some((selected) => selected.id === option.id));
    return filteredRows
      .filter(
        (row) =>
          (row.item?.target_active !== false || showUnmatched) &&
          (!competitors.length || row.offers.length > 0) &&
          (showUnmatched || ((row.offers?.length || 0) > 0 && Number(row.jaco_price) > 0)) &&
          (!category.length ||
            allSelected ||
            category.some((option) => option.id === row.item.category)) &&
          (!search ||
            row.item.name.toLocaleLowerCase("ru").includes(search.toLocaleLowerCase("ru"))),
      )
      .sort((a, b) => {
        const left = value(a);
        const right = value(b);
        if (left == null || left === "") return right == null || right === "" ? 0 : 1;
        if (right == null || right === "") return -1;
        const numeric = [
          "weight",
          "jaco_price",
          "min",
          "average",
          "max",
          "delta",
          "count",
        ].includes(sort.field);
        const result = numeric
          ? Number(left) - Number(right)
          : String(left).localeCompare(String(right), "ru");
        return (
          (sort.direction === "asc" ? result : -result) ||
          a.item.name.localeCompare(b.item.name, "ru")
        );
      });
  }, [filteredRows, categories, category, competitors, search, sort, showUnmatched]);
  const sortBy = (field) =>
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === "asc" ? "desc" : "asc",
    }));
  const heading = (field, label) => (
    <TableSortLabel
      active={sort.field === field}
      direction={sort.field === field ? sort.direction : "asc"}
      onClick={() => sortBy(field)}
    >
      {label}
    </TableSortLabel>
  );
  const [loading, setLoading] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [matchingOpen, setMatchingOpen] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [proposals, setProposals] = useState([]);
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewItem, setReviewItem] = useState(null);
  const [showStaleProposals, setShowStaleProposals] = useState(false);
  const visibleProposals = proposals.filter(
    (proposal) =>
      (!reviewItem || String(proposal.jaco_item?.id) === String(reviewItem.id)) &&
      (showStaleProposals || proposal.is_current),
  );

  const reviewPageCount = Math.max(1, Math.ceil(visibleProposals.length / 20));
  const currentReviewPage = Math.min(reviewPage, reviewPageCount - 1);
  const pageProposals = visibleProposals.slice(
    currentReviewPage * 20,
    (currentReviewPage + 1) * 20,
  );

  useEffect(() => {
    let active = true;
    api("get_jaco_catalog", {})
      .then((res) => {
        if (!res?.st) throw new Error(res?.message || res?.text || "Ошибка загрузки городов");
        if (active) {
          setCities(res.cities || []);
          if (res.default_city_id) selectCity(String(res.default_city_id));
        }
      })
      .catch((error) => {
        if (active) onError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectCity = (value) => {
    setMatchNotice("");
    setMatchPreview(null);
    setCityId(value);
    setCategory([]);
    setCompetitors([]);
    setSearch("");
  };

  useEffect(() => {
    if (!cityId) return;
    let active = true;
    setRows([]);
    setCoverage(null);
    setSourceSnapshots([]);
    setMatchSources([]);
    setMatchPreview(null);
    setSelectedRow(null);
    setHistoryOffer(null);
    setLoading(true);
    api("get_price_comparison", { city_id: cityId, snapshot_date: snapshotDate || undefined })
      .then((res) => {
        if (!res?.st) throw new Error(res?.message || res?.text || "Ошибка загрузки отчёта");
        if (active) {
          setRows(res.items || []);
          setCoverage(res.matching_coverage || null);
          setSourceSnapshots(res.source_snapshots || []);
          setMatchSources(
            (res.source_snapshots || [])
              .filter((source) => source.matching_eligible && source.source_code)
              .map((source) => ({ id: source.source_code, name: source.source })),
          );
        }
      })
      .catch((error) => {
        if (active) onError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cityId, snapshotDate, refreshKey]);

  const loadProposals = async (item = null) => {
    setReviewBusy(true);
    try {
      const res = await api("get_match_review", { city_id: cityId });
      if (!res?.st) throw new Error(res?.message || res?.text || "Ошибка загрузки предложений");
      setProposals(res.proposals || []);
      setReviewPage(0);
      setReviewItem(item);
      setShowStaleProposals(false);
      setSelectedRow(null);
      setHistoryOffer(null);
      setReviewOpen(true);
    } catch (error) {
      onError(error.message);
    } finally {
      setReviewBusy(false);
    }
  };

  const previewMatching = async () => {
    if (!cityId || !matchSources.length) return;
    setReviewBusy(true);
    setMatchPreview(null);
    try {
      const res = await api("preview_matching", {
        city_id: cityId,
        source_codes: matchSources.map((source) => source.id),
      });
      if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось оценить пакет");
      setMatchPreview(res);
    } catch (error) {
      onError(error.message);
    } finally {
      setReviewBusy(false);
    }
  };

  const startMatching = async () => {
    if (
      !cityId ||
      !matchSources.length ||
      !Number.isInteger(Number(matchBudget)) ||
      Number(matchBudget) < 1 ||
      Number(matchBudget) > 100
    ) {
      onError("Выберите источники и лимит вызовов AI от 1 до 100.");
      return;
    }
    setReviewBusy(true);
    setMatchNotice("");
    try {
      const res = await api("start_matching", {
        city_id: cityId,
        source_codes: matchSources.map((source) => source.id),
        max_calls: Number(matchBudget),
      });
      if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось запустить подбор");
      setMatchNotice(res.message || "Подбор поставлен в очередь.");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      onError(error.message);
    } finally {
      setReviewBusy(false);
    }
  };

  const review = async (proposalId, decision) => {
    setReviewBusy(true);
    try {
      const res = await api("review_match", { proposal_id: proposalId, decision });
      if (!res?.st) throw new Error(res?.message || res?.text || "Ошибка сохранения решения");
      setProposals([]);
      setRefreshKey((key) => key + 1);
      const updated = await api("get_match_review", { city_id: cityId }).catch(() => {
        throw new Error(
          "Решение сохранено, но очередь не удалось обновить. Откройте проверку заново.",
        );
      });
      if (!updated?.st) {
        throw new Error(
          updated?.message ||
            updated?.text ||
            "Решение сохранено, но очередь не удалось обновить. Откройте проверку заново.",
        );
      }
      setProposals(updated.proposals || []);
    } catch (error) {
      onError(error.message);
    } finally {
      setReviewBusy(false);
    }
  };

  const openItemComparison = (row) => {
    setHistoryOffer(null);
    setSelectedRow(row);
  };

  const filters = (
    <Box
      sx={{
        display: "flex",
        gap: 1.5,
        flexDirection: { xs: "column", md: "row" },
        alignItems: { xs: "stretch", md: "center" },
        width: "100%",
        flexWrap: "wrap",
      }}
    >
      <JacoSelect
        label="Город"
        options={cities}
        value={cityId}
        disabled={loading || reviewBusy}
        allowNone={false}
        onChange={(event) => selectCity(event.target.value)}
        sx={{ flex: 1, minWidth: { md: 150 } }}
      />
      <Box sx={{ flex: 1, minWidth: { md: 170 } }}>
        <JacoDatePicker
          label="Дата цен конкурентов"
          value={snapshotDate}
          maxDate={dayjs()}
          clearable
          disabled={!cityId || loading}
          onChange={(value) => {
            if (!value || value.isValid())
              setSnapshotDate(value ? value.format("YYYY-MM-DD") : null);
          }}
        />
      </Box>
      <Box sx={{ flex: 1, minWidth: { md: 180 } }}>
        <JacoAutocomplete
          multiple
          disableCloseOnSelect
          limitTags={1}
          label="Категория"
          options={[ALL_CATEGORIES, ...categories]}
          value={category.length ? category : [ALL_CATEGORIES]}
          disabled={!cityId || loading}
          onChange={(_, selected, reason, details) => {
            if (reason === "clear" || details?.option?.id === ALL_CATEGORIES.id) {
              setCategory([]);
              return;
            }
            setCategory(selected.filter((option) => option.id !== ALL_CATEGORIES.id));
          }}
          getOptionKey={(option) => option.id}
          isOptionEqualToValue={(option, selected) => option.id === selected.id}
          autocompleteSx={{ width: "100%" }}
        />
      </Box>
      <Box sx={{ flex: 1, minWidth: { md: 180 } }}>
        <JacoAutocomplete
          multiple
          limitTags={1}
          label="Конкурент"
          options={competitorOptions}
          value={competitors}
          disabled={!cityId || loading}
          onChange={(_, selected) => setCompetitors(selected)}
          getOptionKey={(option) => option.id}
          isOptionEqualToValue={(option, selected) => option.id === selected.id}
          autocompleteSx={{ width: "100%" }}
        />
      </Box>
      <JacoSearchField
        minLength={1}
        label="Поиск товара"
        value={search}
        onValueChange={setSearch}
        disabled={!cityId || loading}
        sx={{ flex: 1, minWidth: { md: 180 } }}
      />
    </Box>
  );

  return (
    <JacoSurface sx={{ p: 2.5 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          mb: 2,
          flexWrap: "wrap",
        }}
      >
        <Typography
          variant="body2"
          color="text.secondary"
        >
          {snapshotDate ? `Цены конкурентов до ${snapshotDate}` : "Последние цены конкурентов"} ·
          Цена JACO сейчас
        </Typography>
        <FormControlLabel
          control={
            <Switch
              checked={showUnmatched}
              onChange={(event) => setShowUnmatched(event.target.checked)}
            />
          }
          label="Показать без аналогов"
        />
      </Box>
      <Box
        sx={{
          display: "flex",
          gap: 1.5,
          alignItems: { xs: "stretch", md: "center" },
          flexDirection: { xs: "column", md: "row" },
          mb: 2,
        }}
      >
        {isMobile ? (
          <Accordion
            expanded={filtersOpen}
            onChange={(_, expanded) => setFiltersOpen(expanded)}
            disableGutters
          >
            <AccordionSummary
              expandIcon={<ExpandMoreIcon />}
              aria-controls="competitor-filters-content"
              id="competitor-filters-header"
              sx={{ px: 2 }}
            >
              <Typography>Фильтры</Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ px: 2, pb: 2, pt: 1 }}>{filters}</AccordionDetails>
          </Accordion>
        ) : (
          <Box sx={{ flex: 1 }}>{filters}</Box>
        )}
        <JacoButton
          disabled={!cityId || loading || reviewBusy}
          onClick={() => loadProposals()}
        >
          На проверку
          {coverage?.pending_review_count != null ? ` · ${coverage.pending_review_count}` : ""}
        </JacoButton>
        <JacoButton
          tone="secondary"
          disabled={!cityId || loading || reviewBusy}
          onClick={() => setMatchingOpen(true)}
        >
          Подобрать аналоги
        </JacoButton>
      </Box>
      <JacoModal
        open={Boolean(selectedRow)}
        onClose={() => {
          setSelectedRow(null);
          setHistoryOffer(null);
        }}
        title={selectedRow?.item.name || "Предложения конкурентов"}
        maxWidth="md"
      >
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mb: 2 }}
        >
          Подтверждённые текущие сопоставления. Дата указана для каждого снимка; цена JACO —
          текущая.
        </Typography>
        {!selectedRow?.offers?.length ? (
          <Box>
            <Typography>
              Нет подтверждённых цен для этого товара. Сопоставление может отсутствовать, устареть
              или не иметь цены в доступном снимке на выбранную дату.
            </Typography>
            {sourceSnapshots.length === 0 ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 1 }}
              >
                Для выбранного города нет источников, поддерживающих сопоставление товаров.
              </Typography>
            ) : (
              <Box sx={{ mt: 1 }}>
                <Typography
                  variant="body2"
                  color="text.secondary"
                >
                  Состояние источников:
                </Typography>
                {sourceSnapshots.map((source, index) => (
                  <Typography
                    key={`${source.source}-${index}`}
                    variant="body2"
                    color="text.secondary"
                  >
                    {source.source}:{" "}
                    {source.status === "completed"
                      ? "снимок доступен"
                      : source.status === "failed" || source.status === "completed_with_errors"
                        ? "сбор с ошибкой"
                        : "нет снимка"}
                    {source.snapshot_date ? ` · ${source.snapshot_date}` : ""}
                    {source.last_good_date && source.last_good_date !== source.snapshot_date
                      ? ` · последний пригодный ${source.last_good_date}`
                      : ""}
                  </Typography>
                ))}
              </Box>
            )}
            <JacoButton
              sx={{ mt: 2 }}
              disabled={reviewBusy}
              onClick={() => loadProposals(selectedRow?.item)}
            >
              Проверить предложения для товара
            </JacoButton>
          </Box>
        ) : (
          <TableContainer>
            <Table
              size="small"
              aria-label="Предложения конкурентов"
            >
              <TableHead>
                <TableRow>
                  <TableCell>Конкурент</TableCell>
                  <TableCell>Товар конкурента</TableCell>
                  <TableCell align="right">Цена, ₽</TableCell>
                  <TableCell>Дата снимка</TableCell>
                  <TableCell>В расчёте</TableCell>
                  <TableCell>История</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {selectedRow.offers.map((offer, index) => (
                  <TableRow key={`${offer.source}-${index}`}>
                    <TableCell>{offer.source || "—"}</TableCell>
                    <TableCell>
                      {offer.name || "—"}
                      {offer.weight ? ` · ${offer.weight}` : ""}
                      {offer.composition ? (
                        <Typography
                          variant="caption"
                          display="block"
                          color="text.secondary"
                        >
                          {offer.composition}
                        </Typography>
                      ) : null}
                    </TableCell>
                    <TableCell align="right">{offer.price}</TableCell>
                    <TableCell>{offer.snapshot_date || "—"}</TableCell>
                    <TableCell>{offer.included_in_summary ? "Да" : "Нет"}</TableCell>
                    <TableCell>
                      {offer.source_code && offer.source_item_id ? (
                        <JacoButton
                          tone="secondary"
                          onClick={() => setHistoryOffer(offer)}
                        >
                          История цен
                        </JacoButton>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {selectedRow?.review_candidates?.length > 0 && (
          <Box sx={{ mt: 3 }}>
            <Typography variant="subtitle1">Предложения для проверки</Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mb: 1 }}
            >
              Эти товары предложены для сопоставления. Они не участвуют в расчёте цен до
              подтверждения.
            </Typography>
            <Typography
              variant="body2"
              sx={{ mb: 1 }}
            >
              <strong>JACO:</strong> вес {selectedRow.item.weight || "не указан"}; состав:{" "}
              {selectedRow.item.composition || "не указан"}
            </Typography>
            <TableContainer>
              <Table
                size="small"
                aria-label="Неподтверждённые предложения конкурентов"
              >
                <TableHead>
                  <TableRow>
                    <TableCell>Конкурент</TableCell>
                    <TableCell>Товар конкурента</TableCell>
                    <TableCell align="right">Цена, ₽</TableCell>
                    <TableCell>Дата снимка</TableCell>
                    <TableCell>Проверка</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {selectedRow.review_candidates.map((candidate) => (
                    <TableRow key={candidate.proposal_id}>
                      <TableCell>{candidate.source || "—"}</TableCell>
                      <TableCell>
                        {candidate.name || "—"}
                        <Typography variant="body2">
                          Вес: {candidate.weight || "не указан"}; состав:{" "}
                          {candidate.composition || "не указан"}
                        </Typography>
                        <Typography
                          variant="body2"
                          color={
                            candidate.decision === "different" ? "warning.main" : "text.secondary"
                          }
                        >
                          {decisionLabel(candidate.decision)}. {candidate.reason}
                        </Typography>
                        {!candidate.is_current && (
                          <Typography
                            variant="body2"
                            color="warning.main"
                          >
                            Данные устарели или недоступны для подтверждения.
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">{candidate.price ?? "—"}</TableCell>
                      <TableCell>{candidate.snapshot_date || "—"}</TableCell>
                      <TableCell>
                        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                          <JacoButton
                            disabled={reviewBusy || !candidate.is_current}
                            onClick={() => review(candidate.proposal_id, "confirm")}
                          >
                            Добавить в сравнение
                          </JacoButton>
                          <JacoButton
                            tone="secondary"
                            disabled={reviewBusy}
                            onClick={() => review(candidate.proposal_id, "reject")}
                          >
                            Отклонить
                          </JacoButton>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}
        {historyOffer && (
          <CompetitorPriceHistory
            api={api}
            offer={historyOffer}
          />
        )}
      </JacoModal>
      <JacoModal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title={reviewItem ? `Сопоставления: ${reviewItem.name}` : "Проверка сопоставлений"}
        maxWidth="lg"
      >
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            gap: 1.5,
            flexWrap: "wrap",
            mb: 2,
          }}
        >
          <JacoStatusChip
            label={`Ожидают решения: ${visibleProposals.length}`}
            tone="warning"
            variant="soft"
          />
          <FormControlLabel
            control={
              <Switch
                checked={showStaleProposals}
                onChange={(event) => {
                  setShowStaleProposals(event.target.checked);
                  setReviewPage(0);
                }}
              />
            }
            label="Показать устаревшие"
          />
        </Box>
        {reviewBusy ? (
          <CircularProgress aria-label="Обновление очереди сопоставлений" />
        ) : visibleProposals.length === 0 ? (
          <Typography>
            {reviewItem
              ? "Для этого товара нет предложений для проверки."
              : "Нет предложений для проверки"}
          </Typography>
        ) : (
          pageProposals.map((proposal) => (
            <Box
              key={proposal.id}
              sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 2, mb: 2 }}
            >
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                  gap: 2,
                  mb: 1.5,
                }}
              >
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                  >
                    JACO
                  </Typography>
                  <Typography fontWeight={600}>
                    {proposal.jaco_item?.name || "Товар недоступен"}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                  >
                    {proposal.jaco_item?.category || "—"} · Вес: {proposal.jaco_item?.weight || "—"}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ mt: 1 }}
                  >
                    {proposal.jaco_item?.composition || "Состав не указан"}
                  </Typography>
                  <Typography
                    fontWeight={600}
                    sx={{ mt: 1 }}
                  >
                    {proposal.jaco_price != null ? `${proposal.jaco_price} ₽` : "Цена не указана"}
                  </Typography>
                </Box>
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                  >
                    {proposal.source_name} · {proposal.snapshot_date}
                  </Typography>
                  <Typography fontWeight={600}>
                    {proposal.competitor_item?.dish_name || "Снимок недоступен"}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                  >
                    {proposal.competitor_item?.category || "—"} · Вес:{" "}
                    {proposal.competitor_item?.weight || "—"}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ mt: 1 }}
                  >
                    {proposal.competitor_item?.composition || "Состав не указан"}
                  </Typography>
                  <Typography
                    fontWeight={600}
                    sx={{ mt: 1 }}
                  >
                    {proposal.competitor_item?.price != null
                      ? `${proposal.competitor_item.price} ${proposal.competitor_item.currency === "RUB" ? "₽" : proposal.competitor_item.currency || ""}`
                      : "Цена не указана"}
                  </Typography>
                </Box>
              </Box>
              <JacoStatusChip
                label={
                  typeof proposal.confidence === "number"
                    ? `Уверенность AI: ${Math.round(proposal.confidence * 100)}%`
                    : "Уверенность не оценена"
                }
                tone="warning"
                variant="soft"
                sx={{ mb: 1 }}
              />
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mb: 1 }}
              >
                {decisionLabel(proposal.decision)}. {proposal.reason}
              </Typography>
              {!proposal.is_current && (
                <Typography
                  variant="body2"
                  color="warning.main"
                >
                  Данные устарели или недоступны для подтверждения.
                </Typography>
              )}
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
                <JacoButton
                  disabled={
                    reviewBusy ||
                    !proposal.is_current ||
                    !proposal.jaco_item ||
                    !proposal.competitor_item
                  }
                  onClick={() => review(proposal.id, "confirm")}
                >
                  Добавить в сравнение
                </JacoButton>
                <JacoButton
                  tone="secondary"
                  disabled={reviewBusy}
                  onClick={() => review(proposal.id, "reject")}
                >
                  Отклонить
                </JacoButton>
              </Box>
            </Box>
          ))
        )}
        {visibleProposals.length > 20 && (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1.5,
              mt: 2,
            }}
          >
            <JacoButton
              tone="secondary"
              disabled={reviewBusy || currentReviewPage === 0}
              onClick={() => setReviewPage(currentReviewPage - 1)}
            >
              Назад
            </JacoButton>
            <Typography
              variant="body2"
              color="text.secondary"
              aria-live="polite"
              aria-atomic="true"
            >
              {currentReviewPage * 20 + 1}–
              {Math.min((currentReviewPage + 1) * 20, visibleProposals.length)} из{" "}
              {visibleProposals.length}
            </Typography>
            <JacoButton
              tone="secondary"
              disabled={reviewBusy || currentReviewPage >= reviewPageCount - 1}
              onClick={() => setReviewPage(currentReviewPage + 1)}
            >
              Далее
            </JacoButton>
          </Box>
        )}
      </JacoModal>
      <JacoModal
        open={matchingOpen}
        onClose={() => setMatchingOpen(false)}
        title="Подбор аналогов"
        maxWidth="md"
      >
        {coverage?.latest_run && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mb: 2 }}
          >
            Последний подбор:{" "}
            {{
              queued: "в очереди",
              running: "выполняется",
              completed: "завершён",
              budget_exhausted: "достигнут лимит запуска",
              failed: "ошибка",
            }[coverage.latest_run.status] || "статус недоступен"}{" "}
            · обработано товаров: {coverage.latest_run.processed_items}
          </Typography>
        )}
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mb: 2 }}
        >
          Точные совпадения и совпадения с уверенностью AI выше 85% попадут в отчёт автоматически.
          Остальные — на проверку.
        </Typography>
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", mb: 2 }}>
          <JacoAutocomplete
            multiple
            label="Источники для подбора"
            options={sourceSnapshots
              .filter((source) => source.matching_eligible && source.source_code)
              .map((source) => ({
                id: source.source_code,
                name: `${source.source} · ${source.snapshot_date}`,
              }))}
            value={matchSources}
            onChange={(_, values) => {
              setMatchSources(values);
              setMatchPreview(null);
            }}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            sx={{ minWidth: { xs: "100%", sm: 340 }, flex: 1 }}
          />
          <JacoTextInput
            label="Лимит вызовов AI"
            type="number"
            value={matchBudget}
            onChange={(event) => setMatchBudget(event.target.value)}
            slotProps={{ htmlInput: { min: 1, max: 100 } }}
            sx={{ width: 170 }}
          />
          <JacoButton
            tone="secondary"
            disabled={reviewBusy || !matchSources.length}
            onClick={previewMatching}
          >
            Оценить пакет
          </JacoButton>
          <JacoButton
            disabled={reviewBusy || !matchPreview}
            onClick={startMatching}
          >
            Запустить подбор
          </JacoButton>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ width: "100%" }}
          >
            Оценка бесплатна. Лимит ограничивает число запросов AI в этом запуске.
          </Typography>
          {matchPreview && (
            <Typography
              variant="body2"
              sx={{ width: "100%" }}
            >
              Предварительно: {matchPreview.unresolved_candidate_pairs} новых пар в{" "}
              {matchPreview.items_needing_model} товарах JACO; до{" "}
              {matchPreview.estimated_calls_without_retries} вызовов без повторов. В этом пакете
              лимит {matchBudget || "—"}. Оценка может измениться при новом снимке или параллельном
              решении.
            </Typography>
          )}
          {matchNotice && <Typography color="success.main">{matchNotice}</Typography>}
        </Box>
      </JacoModal>
      {loading ? (
        <Box>
          <CircularProgress />
        </Box>
      ) : (
        <TableContainer sx={{ maxHeight: "50dvh" }}>
          <Table
            size="small"
            stickyHeader
          >
            <TableHead>
              <TableRow>
                <TableCell>{heading("name", "Товар JACO")}</TableCell>
                <TableCell>{heading("category", "Категория")}</TableCell>
                <TableCell>{heading("weight", "Вес")}</TableCell>
                <TableCell align="right">{heading("jaco_price", "JACO, ₽")}</TableCell>
                <TableCell align="right">{heading("min", "Мин., ₽")}</TableCell>
                <TableCell align="right">{heading("average", "Средняя, ₽")}</TableCell>
                <TableCell align="right">{heading("max", "Макс., ₽")}</TableCell>
                <TableCell>{heading("delta", "Сравнение")}</TableCell>
                <TableCell>{heading("count", "Конкуренты")}</TableCell>
                <TableCell>{heading("snapshot_date", "Даты цен")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10}>
                    {cityId ? (
                      <Box>
                        <Typography>
                          {showUnmatched || competitors.length || category.length || search
                            ? "Нет товаров по выбранным условиям."
                            : "Нет подтверждённых аналогов на выбранную дату."}
                        </Typography>
                        <Typography
                          variant="body2"
                          color="text.secondary"
                        >
                          Активных целей JACO: {coverage?.active_catalog_items ?? "—"}; товаров с
                          подтверждёнными ценами: {coverage?.items_with_confirmed_offers ?? "—"};
                          пригодных снимков источников:{" "}
                          {sourceSnapshots.filter((source) => source.status === "completed").length}{" "}
                          из {sourceSnapshots.length}.
                        </Typography>
                      </Box>
                    ) : (
                      "Выберите город"
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((row) => {
                  const dates = [
                    ...new Set(
                      (row.offers || [])
                        .filter((offer) => offer.included_in_summary)
                        .map((offer) => offer.snapshot_date)
                        .filter(Boolean),
                    ),
                  ].sort();
                  const delta =
                    row.jaco_price != null && row.average != null
                      ? row.jaco_price - row.average
                      : null;
                  return (
                    <TableRow
                      key={row.item.id}
                      hover
                      onClick={(event) => {
                        if (
                          event.target.closest(
                            "button, a, input, select, textarea, [role='button']",
                          )
                        )
                          return;
                        openItemComparison(row);
                      }}
                      sx={{
                        cursor: "pointer",
                        "&:hover": { backgroundColor: uiTableColors.rowHover },
                        "&:hover [data-price-item-action]": { textDecoration: "none" },
                      }}
                    >
                      <TableCell>
                        <JacoTextAction
                          aria-label={`Сравнение цен: ${row.item.name}`}
                          data-price-item-action
                          onClick={(event) => {
                            event.stopPropagation();
                            openItemComparison(row);
                          }}
                        >
                          {row.item.name}
                        </JacoTextAction>
                      </TableCell>
                      <TableCell>{row.item.category || "—"}</TableCell>
                      <TableCell>{row.item.weight || "—"}</TableCell>
                      <TableCell align="right">{row.jaco_price ?? "—"}</TableCell>
                      <TableCell align="right">{row.min ?? "—"}</TableCell>
                      <TableCell align="right">{row.average ?? "—"}</TableCell>
                      <TableCell align="right">{row.max ?? "—"}</TableCell>
                      <TableCell>
                        {delta == null ? (
                          "Нет данных"
                        ) : (
                          <Typography
                            variant="body2"
                            sx={{
                              color:
                                delta > 0
                                  ? theme.palette.error.main
                                  : delta < 0
                                    ? theme.palette.success.main
                                    : theme.palette.text.primary,
                            }}
                          >
                            {delta > 0 ? "+" : ""}
                            {Number(delta.toFixed(2))} ₽
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>{row.count || "—"}</TableCell>
                      <TableCell>
                        {dates.length > 1 ? `${dates[0]} — ${dates.at(-1)}` : dates[0] || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </JacoSurface>
  );
}
