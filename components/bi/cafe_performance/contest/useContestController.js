"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useContestVersions from "./useContestVersions";
import {
  CONTEST_NOMINATIONS,
  buildContestDetailsPayload,
  buildContestParticipants,
  buildContestPayload,
  contestBaseKey,
  contestQueryKey,
  getContestMetrics,
  getContestPoints,
  sortContestRows,
  validateContestPoints,
  positiveId,
  validDate,
  validateContestFilters,
} from "./model";

const emptyParticipants = () => ({
  options: [],
  loading: false,
  error: "",
  validationError: "",
  loaded: false,
});
const emptyPageState = () => ({
  pageLoading: false,
  pageError: "",
  requestedPage: null,
  requestedPerPage: null,
});
const emptyDetail = () => ({
  open: false,
  employee: null,
  data: null,
  loading: false,
  error: "",
  validationError: "",
  page: 0,
  perPage: 50,
  date: null,
  periodDays: [],
  ...emptyPageState(),
});
const versionFor = (filters, nomination, previous) =>
  previous?.nomination === nomination && contestBaseKey(previous) === contestBaseKey(filters)
    ? previous.version_id
    : undefined;
const catalogFor = (filters, nomination, versionId) =>
  JSON.stringify([contestBaseKey(filters), nomination, versionId ?? null]);
const snapshot = (filters, draft, previous) => ({
  date_start: filters.date_start,
  date_end: filters.date_end,
  point_list: (Array.isArray(filters.point_list) ? filters.point_list : []).map((point) => ({
    id: point?.id,
    name: point?.name,
  })),
  nomination: draft.nomination,
  employee_id: draft.employee_id,
  ...(versionFor(filters, draft.nomination, previous) != null
    ? { version_id: previous.version_id }
    : {}),
});

class ContestResponseError extends Error {}

const usesLocalRatingSort = (nomination) =>
  ["kitchen_load", "quality", "manager_speed", "courier"].includes(nomination);
const usesFullOrderDetails = (nomination) => ["manager_speed", "courier"].includes(nomination);

function getParticipantCriteria(filters, draft, points, config, applied) {
  const next = snapshot(filters, { nomination: draft.nomination, employee_id: null }, applied);
  return {
    next,
    issue: validateContestPoints(next, points, config) || validateContestFilters(next),
  };
}

function assertResponse(response, filters, details = false, fullList = false, allOrders = false) {
  if (response?.st !== true)
    throw new ContestResponseError(response?.text || "Не удалось загрузить данные конкурса.");
  if (
    filters.version_id == null
      ? response.meta?.version != null
      : Number(response.meta?.version?.id) !== Number(filters.version_id) ||
        response.meta?.requested_period?.date_start !== filters.date_start ||
        response.meta?.requested_period?.date_end !== filters.date_end ||
        response.meta?.nomination !== filters.nomination ||
        response.meta?.points?.length !== 1 ||
        Number(response.meta.points[0]?.point_id) !== Number(filters.point_list[0].id)
  )
    throw new ContestResponseError("Сервер вернул данные другой версии конкурса.");
  const pagination = response.pagination;
  const fullOrders = details && allOrders && response.meta?.all_orders === true;
  const validPagination =
    Number.isInteger(pagination?.total) &&
    pagination.total >= 0 &&
    Number.isInteger(pagination.page) &&
    pagination.page >= 1 &&
    Number.isInteger(pagination.per_page) &&
    pagination.per_page >= 1 &&
    (fullList || fullOrders
      ? (!fullList || response.meta?.all_participants === true) &&
        pagination.page === 1 &&
        response.rows?.length === pagination.total &&
        pagination.per_page === Math.max(1, pagination.total)
      : pagination.per_page <= 200);
  if (
    !Array.isArray(response.rows) ||
    !validPagination ||
    !response.meta ||
    typeof response.meta !== "object" ||
    !Array.isArray(response.meta.points) ||
    (!details &&
      response.rows.some(
        (row) => !row || !positiveId(row.employee_id) || !positiveId(row.point_id),
      )) ||
    (details &&
      (!response.summary ||
        typeof response.summary !== "object" ||
        ["days", "shifts", "events", "unclassified_events"].some(
          (field) => !Array.isArray(response[field]),
        )))
  ) {
    throw new ContestResponseError("Сервер вернул неполные данные конкурса. Повторите запрос.");
  }
  return response;
}

export default function useContestController({
  api,
  config,
  points,
  active,
  bootstrapped,
  filters,
  appliedFilters,
  onApplyFilters,
}) {
  const canView = config?.can_view === true;
  const enabled = Boolean(active && bootstrapped && canView);
  const allowedPoints = getContestPoints(points, config);
  const scopeKey = JSON.stringify([
    config?.point_ids ?? null,
    allowedPoints.map((point) => Number(point.id)),
  ]);
  const [draft, setDraft] = useState({ nomination: "kitchen_load", employee_id: null });
  const [applied, setApplied] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [sortBy, setSortBy] = useState("rank");
  const [sortDir, setSortDir] = useState("asc");
  const [revision, setRevision] = useState(0);
  const [participants, setParticipants] = useState(emptyParticipants);
  const [detail, setDetail] = useState(emptyDetail);
  const apiRef = useRef(api);
  const current = useRef(null);
  const mounted = useRef(false);
  const sequences = useRef({ list: 0, participants: 0, detail: 0 });
  const loadedKey = useRef("");
  const detailViewKey = useRef("");
  const orderDetailMode = useRef(null);
  const courierPeriod = useRef(null);
  const participantCache = useRef(new Map());
  const participantPending = useRef("");
  const participantOpen = useRef(false);
  const participantLoader = useRef(null);
  const previousDraftBase = useRef(contestBaseKey(filters));
  const dirty =
    !applied ||
    contestBaseKey(filters) !== contestBaseKey(applied) ||
    draft.nomination !== applied.nomination ||
    draft.employee_id !== applied.employee_id;
  const catalogKey = catalogFor(filters, draft.nomination, versionFor(filters, draft.nomination, applied));
  const canLoadParticipants =
    enabled && !getParticipantCriteria(filters, draft, allowedPoints, config).issue;
  apiRef.current = api;
  current.current = {
    enabled,
    canView,
    config,
    allowedPoints,
    scopeKey,
    applied,
    filters,
    draft,
    detail,
    dirty,
    catalogKey,
  };

  const invalidate = useCallback(() => {
    sequences.current.list++;
    sequences.current.participants++;
    sequences.current.detail++;
    participantPending.current = "";
  }, []);

  const closeDetails = useCallback(() => {
    sequences.current.detail++;
    detailViewKey.current = "";
    orderDetailMode.current = null;
    courierPeriod.current = null;
    setDetail(emptyDetail());
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      invalidate();
    };
  }, [invalidate]);

  useEffect(() => {
    if (!enabled) {
      participantOpen.current = false;
      invalidate();
      setLoading(false);
      setParticipants((state) => ({ ...state, loading: false }));
      closeDetails();
    }
    if (!canView) {
      participantCache.current.clear();
      loadedKey.current = "";
      setData(null);
      setApplied(null);
      setError("");
      setValidationError("");
      setParticipants(emptyParticipants());
      setDraft((state) => ({ ...state, employee_id: null }));
    }
  }, [enabled, canView, invalidate, closeDetails]);

  useEffect(() => {
    invalidate();
    participantCache.current.clear();
    loadedKey.current = "";
    setParticipants(emptyParticipants());
    closeDetails();
    const issue = validateContestPoints(
      current.current.filters,
      current.current.allowedPoints,
      current.current.config,
    );
    if (enabled && issue) {
      setData(null);
      setLoading(false);
      setValidationError(issue);
      setError("");
    }
  }, [scopeKey, invalidate, closeDetails]);

  const globalKey = contestBaseKey(appliedFilters);
  useEffect(() => {
    if (
      !enabled ||
      (current.current.applied && contestBaseKey(current.current.applied) === globalKey)
    )
      return;
    const next = snapshot(appliedFilters, current.current.draft);
    const issue =
      validateContestPoints(next, current.current.allowedPoints, current.current.config) ||
      validateContestFilters(next);
    if (issue) {
      setValidationError(issue);
      setError("");
      return;
    }
    setApplied(next);
    current.current.applied = next;
    setData(null);
    setError("");
    setValidationError("");
    loadedKey.current = "";
    closeDetails();
  }, [enabled, globalKey, scopeKey, closeDetails]);

  useEffect(() => {
    sequences.current.participants++;
    participantPending.current = "";
    setParticipants({
      options: participantCache.current.get(catalogKey) || [],
      loading: false,
      error: "",
      loaded: participantCache.current.has(catalogKey),
    });
  }, [catalogKey]);

  const sharedDraftBase = contestBaseKey(filters);
  useEffect(() => {
    if (previousDraftBase.current !== sharedDraftBase) {
      previousDraftBase.current = sharedDraftBase;
      setDraft((state) => ({ ...state, employee_id: null }));
    }
  }, [sharedDraftBase]);

  const draftKey = JSON.stringify([contestBaseKey(filters), draft.nomination, draft.employee_id]);
  useEffect(() => {
    sequences.current.list++;
    setError("");
    setLoading(false);
    closeDetails();
  }, [draftKey, closeDetails]);

  const localSort = usesLocalRatingSort(applied?.nomination);
  const query = applied
    ? buildContestPayload(applied, {
        allParticipants: true,
        sortBy: localSort ? "rank" : sortBy,
        sortDir: localSort ? "asc" : sortDir,
      })
    : null;
  const sortedData = useMemo(
    () =>
      localSort && data
        ? { ...data, rows: sortContestRows(data.rows, sortBy, sortDir, applied?.nomination) }
        : data,
    [data, localSort, sortBy, sortDir, applied?.nomination],
  );
  const queryKey = query ? contestQueryKey(query) : "";
  useEffect(() => {
    if (!enabled || !query || dirty || loadedKey.current === `${queryKey}|${revision}`) return;
    const issue =
      validateContestPoints(applied, current.current.allowedPoints, current.current.config) ||
      validateContestFilters(applied);
    if (issue) {
      setData(null);
      setLoading(false);
      setValidationError(issue);
      setError("");
      return;
    }
    const id = ++sequences.current.list;
    const capturedDraft = draftKey;
    const capturedScope = scopeKey;
    loadedKey.current = "";
    setData(null);
    setError("");
    setValidationError("");
    setLoading(true);
    const isCurrent = () =>
      mounted.current &&
      current.current.enabled &&
      sequences.current.list === id &&
      current.current.scopeKey === capturedScope &&
      !current.current.dirty &&
      JSON.stringify([
        contestBaseKey(current.current.filters),
        current.current.draft.nomination,
        current.current.draft.employee_id,
      ]) === capturedDraft;
    (async () => {
      try {
        const response = assertResponse(await apiRef.current("get_contest", query), query, false, true);
        if (!isCurrent()) return;
        if (query.employee_id == null) {
          const key = catalogFor(query, query.nomination, query.version_id);
          const full =
            response.pagination.page === 1 &&
            response.rows.length === response.pagination.total &&
            response.rows.length <= response.pagination.per_page;
          const options = full ? buildContestParticipants(response.rows) : [];
          if (full) participantCache.current.set(key, options);
          else participantCache.current.delete(key);
          if (current.current.catalogKey === key) {
            const reloadCatalog =
              !full && (participantOpen.current || participantPending.current === key);
            sequences.current.participants++;
            participantPending.current = "";
            setParticipants({ options, loading: false, error: "", loaded: full });
            if (reloadCatalog) participantLoader.current?.();
          }
        }
        setData(response);
        loadedKey.current = `${queryKey}|${revision}`;
      } catch (failure) {
        if (isCurrent()) {
          setData(null);
          setError(
            failure instanceof ContestResponseError
              ? failure.message
              : "Не удалось загрузить конкурс.",
          );
        }
      } finally {
        if (isCurrent()) setLoading(false);
      }
    })();
    return () => {
      if (sequences.current.list === id) sequences.current.list++;
    };
  }, [enabled, queryKey, revision, dirty, draftKey, scopeKey]);

  const changeNomination = useCallback(
    (nomination) => {
      if (!CONTEST_NOMINATIONS.some((item) => item.id === nomination)) return;
      invalidate();
      setDraft({ nomination, employee_id: null });
      setError("");
      setValidationError("");
    },
    [invalidate],
  );

  const changeEmployee = useCallback((employee) => {
    const id = employee && typeof employee === "object" ? employee.id : employee;
    if (id != null && !positiveId(id)) return;
    sequences.current.list++;
    sequences.current.detail++;
    setDraft((state) => ({ ...state, employee_id: id == null ? null : Number(id) }));
    setError("");
    setValidationError("");
  }, []);

  const apply = useCallback(
    (sharedFilters = current.current.filters) => {
      if (!current.current.enabled) return false;
      const next = snapshot(sharedFilters, current.current.draft, current.current.applied);
      const issue =
        validateContestPoints(next, current.current.allowedPoints, current.current.config) ||
        validateContestFilters(next);
      invalidate();
      setParticipants((state) => ({ ...state, loading: false }));
      closeDetails();
      if (issue) {
        setValidationError(issue);
        setError("");
        setData(null);
        setLoading(false);
        return false;
      }
      const catalogKey = catalogFor(next, next.nomination, next.version_id);
      const previous = current.current.applied;
      const sameCatalog =
        previous && catalogFor(previous, previous.nomination, previous.version_id) === catalogKey;
      const keepCatalog =
        participantCache.current.has(catalogKey) &&
        (next.employee_id != null || (sameCatalog && previous.employee_id !== next.employee_id));
      if (keepCatalog) {
        setParticipants({
          ...emptyParticipants(),
          options: participantCache.current.get(catalogKey),
          loaded: true,
        });
      } else {
        participantCache.current.delete(catalogKey);
        setParticipants(emptyParticipants());
      }
      current.current.applied = next;
      setApplied(next);
      setSortBy("rank");
      setSortDir("asc");
      setRevision((value) => value + 1);
      onApplyFilters?.(sharedFilters);
      return true;
    },
    [invalidate, closeDetails, onApplyFilters],
  );

  const retry = useCallback(() => {
    if (!current.current.enabled || current.current.dirty) return;
    sequences.current.list++;
    sequences.current.participants++;
    participantPending.current = "";
    participantCache.current.delete(current.current.catalogKey);
    setParticipants(emptyParticipants());
    loadedKey.current = "";
    setRevision((value) => value + 1);
  }, []);

  const changeSort = useCallback(
    (field, direction) => {
      const allowed = [
        "rank",
        "employee_name",
        ...getContestMetrics(current.current.applied?.nomination).map((metric) => metric.key),
      ];
      if (
        !current.current.enabled ||
        current.current.dirty ||
        !allowed.includes(field) ||
        !["asc", "desc"].includes(direction)
      )
        return;
      if (field === sortBy && direction === sortDir) return;
      if (usesLocalRatingSort(current.current.applied?.nomination)) {
        setSortBy(field);
        setSortDir(direction);
        return;
      }
      sequences.current.list++;
      loadedKey.current = "";
      setData(null);
      setLoading(true);
      setSortBy(field);
      setSortDir(direction);
    },
    [sortBy, sortDir],
  );

  const closeParticipants = useCallback(() => {
    participantOpen.current = false;
  }, []);
  const loadParticipants = useCallback(async (options) => {
    const state = current.current;
    if (!state.enabled) return;
    if (options?.background !== true) participantOpen.current = true;
    const { next, issue } = getParticipantCriteria(
      state.filters,
      state.draft,
      state.allowedPoints,
      state.config,
      state.applied,
    );
    if (issue) {
      setParticipants({
        options: [],
        loading: false,
        error: "",
        validationError: issue,
        loaded: false,
      });
      return;
    }
    const key = state.catalogKey;
    if (participantCache.current.has(key)) {
      setParticipants({
        options: participantCache.current.get(key),
        loading: false,
        error: "",
        loaded: true,
      });
      return;
    }
    if (participantPending.current === key) return;
    participantPending.current = key;
    const id = ++sequences.current.participants;
    const isCurrent = () =>
      mounted.current &&
      current.current.enabled &&
      current.current.scopeKey === state.scopeKey &&
      current.current.catalogKey === key &&
      sequences.current.participants === id;
    setParticipants({ options: [], loading: true, error: "", loaded: false });
    try {
      const rows = [];
      let nextPage = 0;
      let total = 0;
      do {
        const result = assertResponse(
          await apiRef.current(
            "get_contest",
            buildContestPayload(next, { page: nextPage, perPage: 200, sortBy: "employee_name" }),
          ),
          next,
        );
        if (!isCurrent()) return;
        if (result.pagination.page !== nextPage + 1 || (nextPage > 0 && result.rows.length === 0))
          throw new ContestResponseError("Не удалось получить полный список участников.");
        rows.push(...result.rows);
        total = result.pagination.total;
        nextPage++;
      } while (rows.length < total);
      const options = buildContestParticipants(rows);
      participantCache.current.set(key, options);
      setParticipants({ options, loading: false, error: "", loaded: true });
    } catch (failure) {
      if (isCurrent())
        setParticipants({
          options: [],
          loading: false,
          error:
            failure instanceof ContestResponseError
              ? failure.message
              : "Не удалось загрузить участников.",
          loaded: false,
        });
    } finally {
      if (isCurrent()) participantPending.current = "";
    }
  }, []);

  participantLoader.current = () => loadParticipants({ background: true });

  const loadDetail = useCallback(async (nextDetail, preservePage = false) => {
    const state = current.current;
    if (
      !state.enabled ||
      state.dirty ||
      !state.applied ||
      !positiveId(nextDetail.employee?.employee_id) ||
      !positiveId(nextDetail.employee?.point_id)
    )
      return;
    const issue =
      validateContestPoints(state.applied, current.current.allowedPoints, current.current.config) ||
      validateContestFilters(state.applied);
    if (issue) {
      sequences.current.detail++;
      detailViewKey.current = "";
      courierPeriod.current = null;
      setDetail({
        ...nextDetail,
        ...emptyPageState(),
        periodDays: [],
        open: true,
        data: null,
        loading: false,
        error: "",
        validationError: issue,
      });
      return;
    }
    if (
      !state.applied.point_list.some(
        (point) => Number(point.id) === Number(nextDetail.employee.point_id),
      )
    )
      return;
    if (
      nextDetail.date &&
      (!validDate(nextDetail.date) ||
        nextDetail.date < state.applied.date_start ||
        nextDetail.date > state.applied.date_end)
    )
      return;
    const id = ++sequences.current.detail;
    const context = contestQueryKey(buildContestPayload(state.applied));
    const viewKey = JSON.stringify([
      context,
      Number(nextDetail.employee.point_id),
      Number(nextDetail.employee.employee_id),
      nextDetail.date || null,
    ]);
    const sourceKey = JSON.stringify([
      context,
      Number(nextDetail.employee.point_id),
      Number(nextDetail.employee.employee_id),
    ]);
    const periodDays =
      state.applied.nomination === "courier" && courierPeriod.current?.key === sourceKey
        ? courierPeriod.current.data.days
        : [];
    const shown = state.detail;
    const keepPage =
      preservePage &&
      state.applied.nomination === "manager_speed" &&
      shown.open &&
      shown.data &&
      !shown.loading &&
      !shown.error &&
      !shown.validationError &&
      detailViewKey.current === viewKey;
    if (!keepPage) detailViewKey.current = "";
    setDetail(
      keepPage
        ? {
            ...shown,
            pageLoading: true,
            pageError: "",
            requestedPage: nextDetail.page,
            requestedPerPage: nextDetail.perPage,
          }
        : {
            ...nextDetail,
            ...emptyPageState(),
            periodDays,
            open: true,
            data: null,
            loading: true,
            error: "",
            validationError: "",
          },
    );
    const isCurrent = () =>
      mounted.current &&
      current.current.enabled &&
      !current.current.dirty &&
      current.current.scopeKey === state.scopeKey &&
      sequences.current.detail === id &&
      current.current.applied &&
      contestQueryKey(buildContestPayload(current.current.applied)) === context;
    try {
      const fullOrderNomination = usesFullOrderDetails(state.applied.nomination);
      const orderContext = JSON.stringify([
        context,
        Number(nextDetail.employee.point_id),
        Number(nextDetail.employee.employee_id),
      ]);
      const requestAllOrders =
        fullOrderNomination &&
        (orderDetailMode.current?.key !== orderContext || orderDetailMode.current.allOrders);
      let requestDetail =
        state.applied.nomination === "kitchen_load"
          ? { ...nextDetail, date: null }
          : requestAllOrders
            ? { ...nextDetail, date: null, page: 0 }
            : nextDetail;
      const payload = buildContestDetailsPayload(state.applied, nextDetail.employee, requestDetail);
      if (requestAllOrders) payload.all_orders = true;
      let response = assertResponse(
        await apiRef.current("get_contest_details", payload),
        state.applied,
        true,
        false,
        requestAllOrders,
      );
      if (!isCurrent()) return;
      const fullOrders = requestAllOrders && response.meta.all_orders === true;
      if (
        Number(response.summary.employee_id) !== Number(nextDetail.employee.employee_id) ||
        Number(response.summary.point_id) !== Number(nextDetail.employee.point_id)
      )
        throw new ContestResponseError("Ответ детализации относится к другому сотруднику.");
      if (state.applied.nomination === "courier" && (fullOrders || !requestDetail.date)) {
        courierPeriod.current = {
          key: sourceKey,
          data: response,
          page: fullOrders ? 0 : response.pagination.page - 1,
          perPage: fullOrders ? nextDetail.perPage : response.pagination.per_page,
        };
      }
      if (fullOrderNomination) {
        orderDetailMode.current = { key: orderContext, allOrders: fullOrders };
        if (requestAllOrders && !fullOrders && (nextDetail.date || nextDetail.page !== 0)) {
          requestDetail = nextDetail;
          response = assertResponse(
            await apiRef.current(
              "get_contest_details",
              buildContestDetailsPayload(state.applied, nextDetail.employee, requestDetail),
            ),
            state.applied,
            true,
          );
          if (!isCurrent()) return;
        }
      }
      if (
        Number(response.summary.employee_id) !== Number(nextDetail.employee.employee_id) ||
        Number(response.summary.point_id) !== Number(nextDetail.employee.point_id)
      )
        throw new ContestResponseError("Ответ детализации относится к другому сотруднику.");
      if (
        state.applied.nomination === "manager_speed" &&
        !fullOrders &&
        (response.pagination.page !== requestDetail.page + 1 ||
          response.pagination.per_page !== requestDetail.perPage)
      ) {
        throw new ContestResponseError("Сервер вернул неполные данные конкурса. Повторите запрос.");
      }
      detailViewKey.current = viewKey;
      const total = fullOrders
        ? response.rows.filter((row) => !nextDetail.date || row.date === nextDetail.date).length
        : 0;
      const page = fullOrders
        ? Math.min(nextDetail.page, Math.max(0, Math.ceil(total / nextDetail.perPage) - 1))
        : nextDetail.page;
      const completeDays =
        state.applied.nomination === "courier" && courierPeriod.current?.key === sourceKey
          ? courierPeriod.current.data.days
          : [];
      setDetail({
        ...nextDetail,
        ...emptyPageState(),
        periodDays: completeDays,
        page,
        open: true,
        data: response,
        loading: false,
        error: "",
        validationError: "",
      });
    } catch (failure) {
      if (isCurrent()) {
        const message =
          failure instanceof ContestResponseError
            ? failure.message
            : "Не удалось загрузить детализацию.";
        setDetail(
          keepPage
            ? {
                ...shown,
                pageLoading: false,
                pageError: message,
                requestedPage: nextDetail.page,
                requestedPerPage: nextDetail.perPage,
              }
            : {
                ...nextDetail,
                ...emptyPageState(),
                periodDays:
                  state.applied.nomination === "courier" && courierPeriod.current?.key === sourceKey
                    ? courierPeriod.current.data.days
                    : [],
                open: true,
                data: null,
                loading: false,
                error: message,
                validationError: "",
              },
        );
      }
    }
  }, []);

  const openDetails = useCallback(
    (employee) => {
      orderDetailMode.current = null;
      courierPeriod.current = null;
      return loadDetail({ ...emptyDetail(), employee });
    },
    [loadDetail],
  );
  const changeDetailDate = useCallback(
    (date) => {
      const state = current.current;
      const nextDate = date || null;
      if (
        state.applied?.nomination === "courier" &&
        nextDate === null &&
        state.detail.date &&
        courierPeriod.current
      ) {
        if (!state.enabled || state.dirty || !state.detail.open) return;
        if (
          validateContestPoints(state.applied, state.allowedPoints, state.config) ||
          validateContestFilters(state.applied)
        )
          return;
        const context = contestQueryKey(buildContestPayload(state.applied));
        const key = JSON.stringify([
          context,
          Number(state.detail.employee?.point_id),
          Number(state.detail.employee?.employee_id),
        ]);
        if (courierPeriod.current.key !== key) return;
        const snapshot = courierPeriod.current;
        sequences.current.detail++;
        detailViewKey.current = JSON.stringify([
          context,
          Number(state.detail.employee.point_id),
          Number(state.detail.employee.employee_id),
          null,
        ]);
        setDetail({
          ...state.detail,
          ...emptyPageState(),
          date: null,
          page: snapshot.data.meta.all_orders === true ? 0 : snapshot.page,
          perPage: snapshot.data.meta.all_orders === true ? state.detail.perPage : snapshot.perPage,
          periodDays: snapshot.data.days,
          data: snapshot.data,
          loading: false,
          error: "",
          validationError: "",
        });
        return;
      }
      if (
        usesFullOrderDetails(state.applied?.nomination) &&
        state.detail.loading &&
        !state.detail.data
      )
        return;
      if (state.applied?.nomination === "kitchen_load") {
        if (
          !state.enabled ||
          state.dirty ||
          !state.detail.open ||
          !state.detail.data ||
          state.detail.loading ||
          state.detail.error ||
          state.detail.validationError
        )
          return;
        if (
          validateContestPoints(state.applied, state.allowedPoints, state.config) ||
          validateContestFilters(state.applied)
        )
          return;
        if (
          nextDate &&
          (!validDate(nextDate) ||
            nextDate < state.applied.date_start ||
            nextDate > state.applied.date_end)
        )
          return;
        setDetail((previous) =>
          previous.open && previous.data === state.detail.data
            ? { ...previous, date: nextDate, page: 0 }
            : previous,
        );
        return;
      }
      if (
        usesFullOrderDetails(state.applied?.nomination) &&
        state.detail.data?.meta.all_orders === true
      ) {
        if (
          !state.enabled ||
          state.dirty ||
          !state.detail.open ||
          state.detail.loading ||
          state.detail.error ||
          state.detail.validationError
        )
          return;
        if (
          validateContestPoints(state.applied, state.allowedPoints, state.config) ||
          validateContestFilters(state.applied)
        )
          return;
        if (
          nextDate &&
          (!validDate(nextDate) ||
            nextDate < state.applied.date_start ||
            nextDate > state.applied.date_end)
        )
          return;
        setDetail((previous) =>
          previous.open && previous.data === state.detail.data
            ? { ...previous, ...emptyPageState(), date: nextDate, page: 0 }
            : previous,
        );
        return;
      }
      if (state.detail.open) return loadDetail({ ...state.detail, date: nextDate, page: 0 });
    },
    [loadDetail],
  );
  const changeDetailPage = useCallback(
    (nextPage, nextPerPage = current.current.detail.perPage) => {
      const state = current.current;
      if (
        !state.detail.open ||
        !Number.isInteger(nextPage) ||
        nextPage < 0 ||
        ![25, 50, 100, 200].includes(nextPerPage)
      )
        return;
      if (
        usesFullOrderDetails(state.applied?.nomination) &&
        state.detail.data?.meta.all_orders === true
      ) {
        if (
          !state.enabled ||
          state.dirty ||
          state.detail.loading ||
          state.detail.error ||
          state.detail.validationError
        )
          return;
        if (
          validateContestPoints(state.applied, state.allowedPoints, state.config) ||
          validateContestFilters(state.applied)
        )
          return;
        const total = state.detail.data.rows.filter(
          (row) => !state.detail.date || row.date === state.detail.date,
        ).length;
        const page =
          nextPerPage === state.detail.perPage
            ? Math.min(nextPage, Math.max(0, Math.ceil(total / nextPerPage) - 1))
            : 0;
        setDetail((previous) =>
          previous.open && previous.data === state.detail.data
            ? { ...previous, ...emptyPageState(), page, perPage: nextPerPage }
            : previous,
        );
        return;
      }
      return loadDetail(
        {
          ...state.detail,
          page: nextPerPage === state.detail.perPage ? nextPage : 0,
          perPage: nextPerPage,
        },
        true,
      );
    },
    [loadDetail],
  );
  const retryDetails = useCallback(() => {
    const state = current.current;
    if (!state.detail.open) return;
    if (state.applied?.nomination === "manager_speed" && state.detail.requestedPage != null) {
      return loadDetail(
        {
          ...state.detail,
          page: state.detail.requestedPage,
          perPage: state.detail.requestedPerPage,
        },
        true,
      );
    }
    return loadDetail(state.detail);
  }, [loadDetail]);
  const detailView = useMemo(() => {
    if (!usesFullOrderDetails(applied?.nomination) || detail.data?.meta.all_orders !== true)
      return detail;
    const source = detail.data;
    const forDate = (rows, field) =>
      detail.date ? rows.filter((row) => row[field] === detail.date) : rows;
    const rows = forDate(source.rows, "date");
    return {
      ...detail,
      ...(applied.nomination === "manager_speed"
        ? { violations: rows.filter((order) => order.over_40 === true) }
        : {}),
      data: {
        ...source,
        days: forDate(source.days, "date"),
        shifts: forDate(source.shifts, "date"),
        events: forDate(source.events, "event_date"),
        unclassified_events: forDate(source.unclassified_events, "event_date"),
        rows: rows.slice(detail.page * detail.perPage, (detail.page + 1) * detail.perPage),
        pagination: { page: detail.page + 1, per_page: detail.perPage, total: rows.length },
      },
    };
  }, [applied?.nomination, detail]);
  const switchVersion = useCallback((versionId) => {
    const state = current.current;
    if (!state.enabled || state.dirty || !state.applied) return;
    invalidate();
    closeDetails();
    loadedKey.current = "";
    const next = { ...state.applied, employee_id: null };
    if (versionId == null) delete next.version_id;
    else next.version_id = versionId;
    current.current.applied = next;
    setDraft({ nomination: next.nomination, employee_id: null });
    setApplied(next);
    setParticipants(emptyParticipants());
    setData(null);
    setError("");
    setValidationError("");
    setSortBy("rank");
    setSortDir("asc");
    setRevision((value) => value + 1);
  }, [invalidate, closeDetails]);
  const versions = useContestVersions({
    apiRef,
    enabled: enabled && !dirty && !!applied && !validateContestPoints(applied, allowedPoints, config),
    scopeKey,
    applied,
    switchVersion,
  });
  return {
    config,
    versions,
    canView,
    active: enabled,
    canLoadParticipants,
    draft,
    applied,
    data: canView ? sortedData : null,
    loading: enabled && loading,
    error: canView ? error : "",
    validationError: canView ? validationError : "",
    dirty,
    sortBy,
    sortDir,
    participants: canView ? { ...participants, contextKey: catalogKey } : emptyParticipants(),
    detail: enabled ? detailView : emptyDetail(),
    changeNomination,
    changeEmployee,
    loadParticipants,
    closeParticipants,
    apply,
    retry,
    changeSort,
    openDetails,
    closeDetails,
    changeDetailDate,
    changeDetailPage,
    retryDetails,
  };
}
