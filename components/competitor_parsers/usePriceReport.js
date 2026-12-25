import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";

export default function usePriceReport({ api, onError, canMatch }) {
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
  const [loading, setLoading] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [matchingOpen, setMatchingOpen] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [proposals, setProposals] = useState([]);
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewItem, setReviewItem] = useState(null);
  const visibleProposals = proposals.filter(
    (proposal) =>
      (!reviewItem || String(proposal.jaco_item?.id) === String(reviewItem.id)) &&
      proposal.is_current,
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
    setSelectedRow(null);
    setHistoryOffer(null);
  }, [cityId, snapshotDate]);

  useEffect(() => {
    if (!cityId) return;
    let active = true;
    setRows([]);
    setCoverage(null);
    setSourceSnapshots([]);
    setMatchSources([]);
    setMatchPreview(null);
    setHistoryOffer(null);
    setLoading(true);
    api("get_price_comparison", { city_id: cityId, snapshot_date: snapshotDate || undefined })
      .then((res) => {
        if (!res?.st) throw new Error(res?.message || res?.text || "Ошибка загрузки отчёта");
        if (active) {
          setRows(res.items || []);
          setSelectedRow((current) =>
            current
              ? (res.items || []).find((item) => item.item.id === current.item.id) || null
              : null,
          );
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
    if (!canMatch || !cityId || !matchSources.length) return;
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
    if (!canMatch) return;
    if (
      !cityId ||
      !matchSources.length ||
      !Number.isInteger(Number(matchBudget)) ||
      Number(matchBudget) < 0 ||
      Number(matchBudget) > 100
    ) {
      onError("Выберите источники и лимит вызовов AI от 0 до 100.");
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
    if (!canMatch) return;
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


  return {
    cities,
    cityId,
    loading,
    reviewBusy,
    selectCity,
    snapshotDate,
    setSnapshotDate,
    categories,
    category,
    setCategory,
    competitorOptions,
    competitors,
    setCompetitors,
    search,
    setSearch,
    visibleRows,
    showUnmatched,
    setShowUnmatched,
    loadProposals,
    coverage,
    setMatchingOpen,
    selectedRow,
    setSelectedRow,
    setHistoryOffer,
    setRefreshKey,
    review,
    historyOffer,
    reviewOpen,
    setReviewOpen,
    reviewItem,
    visibleProposals,
    pageProposals,
    currentReviewPage,
    setReviewPage,
    reviewPageCount,
    matchingOpen,
    sourceSnapshots,
    matchSources,
    setMatchSources,
    setMatchPreview,
    matchBudget,
    setMatchBudget,
    previewMatching,
    matchPreview,
    startMatching,
    matchNotice,
    sort,
    sortBy,
    openItemComparison,
  };
}
