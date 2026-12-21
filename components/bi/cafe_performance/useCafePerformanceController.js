"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import useApi from "@/src/hooks/useApi";
import useMyAlert from "@/src/hooks/useMyAlert";
import formatTime from "@/src/helpers/ui/formatTime";
import useOrderDetailsModal from "@/components/shared/order/useOrderDetailsModal";
import useCafePerformanceStore from "./useCafePerformanceStore";
import { buildOrderTypeNameMap, getStageTypeLabel } from "./config";
import useContestController from "./contest/useContestController";
import {
  buildContestRelativePeriod,
  clampContestDates,
  contestBaseKey,
  getContestPoints,
  scopeContestPoints,
} from "./contest/model";

const CAFE_PERFORMANCE_TABS = [
  { id: 0, key: "dashboard", label: "Дашборд", method: "get_dashboard" },
  { id: 1, key: "kitchen", label: "Кухня", method: "get_kitchen" },
  { id: 2, key: "leaders", label: "Лидеры", method: "get_leaders" },
  { id: 3, key: "quality", label: "Качество", method: "get_quality" },
  { id: 4, key: "delivery", label: "Доставка", method: "get_delivery" },
  { id: 5, key: "contest", label: "Конкурс", method: "get_contest" },
];

const buildRequestPayload = (activeFilters, tabKey) => {
  const payload = {
    period_type: activeFilters.period_type || "day",
    date_start: activeFilters.date_start || null,
    date_end: activeFilters.date_end || null,
    point_list: (activeFilters.point_list || []).map((item) => ({ id: item.id })),
  };

  if (tabKey === "kitchen") {
    payload.category_ids = activeFilters.category_ids || [];
    payload.stage_type = activeFilters.stage_type || "";
  }

  return payload;
};

const buildQueryKey = (tabKey, activeFilters) =>
  JSON.stringify({
    tabKey,
    payload: buildRequestPayload(activeFilters, tabKey),
  });

const getPresetByType = (presets = [], periodType) =>
  presets.find((item) => item.period_type === periodType) || null;

const buildRelativePeriod = (periodType) => {
  const end = dayjs().startOf("day");

  if (periodType === "week") {
    return {
      date_start: end.subtract(6, "day").format("YYYY-MM-DD"),
      date_end: end.format("YYYY-MM-DD"),
      period_label: `${end.subtract(6, "day").format("DD.MM.YYYY")} - ${end.format("DD.MM.YYYY")}`,
    };
  }

  if (periodType === "month") {
    return {
      date_start: end.subtract(29, "day").format("YYYY-MM-DD"),
      date_end: end.format("YYYY-MM-DD"),
      period_label: `${end.subtract(29, "day").format("DD.MM.YYYY")} - ${end.format("DD.MM.YYYY")}`,
    };
  }

  return {
    date_start: end.format("YYYY-MM-DD"),
    date_end: end.format("YYYY-MM-DD"),
    period_label: end.format("DD.MM.YYYY"),
  };
};

const buildPeriodLabel = (dateStart, dateEnd) => {
  if (!dateStart || !dateEnd) return "";

  const start = dayjs(dateStart);
  const end = dayjs(dateEnd);
  if (!start.isValid() || !end.isValid()) return "";
  if (start.isSame(end, "day")) return start.format("DD.MM.YYYY");
  return `${start.format("DD.MM.YYYY")} - ${end.format("DD.MM.YYYY")}`;
};

const buildPeriodFilterState = (defaults = {}, presets = []) => {
  const activePreset = getPresetByType(presets, defaults.period_type) ||
    presets[0] || {
      period_type: defaults.period_type || "day",
      date_start: defaults.date_start || null,
      date_end: defaults.date_end || null,
      period_label: defaults.period_label || "",
    };

  return {
    period_type: activePreset.period_type || "day",
    date_start: activePreset.date_start || defaults.date_start || null,
    date_end: activePreset.date_end || defaults.date_end || null,
    period_label: activePreset.period_label || defaults.period_label || "",
  };
};

export default function useCafePerformanceController() {
  const { isAlert, showAlert, closeAlert, alertStatus, alertMessage } = useMyAlert();
  const [freshBootstrap, setFreshBootstrap] = useState(false);
  const [contestOrderLoading, setContestOrderLoading] = useState(false);
  const [contestOrderOwner, setContestOrderOwner] = useState(false);
  const [contestOrderError, setContestOrderError] = useState("");
  const [employeeDetails, setEmployeeDetails] = useState({
    open: false,
    loading: false,
    data: null,
    employee: null,
    page: 0,
    perPage: 25,
  });
  const [slaCategoryDetails, setSlaCategoryDetails] = useState({
    open: false,
    loading: false,
    data: null,
    metric: null,
    category: null,
    page: 0,
    perPage: 25,
  });
  const [metricDetails, setMetricDetails] = useState({
    open: false,
    loading: false,
    data: null,
    metric: null,
    sourceMetric: null,
    orderType: null,
    paginationRowsLabel: null,
    page: 0,
    perPage: 50,
  });

  const module = useCafePerformanceStore((s) => s.module);
  const moduleName = useCafePerformanceStore((s) => s.moduleName);
  const loading = useCafePerformanceStore((s) => s.loading);
  const bootstrapped = useCafePerformanceStore((s) => s.bootstrapped);
  const tab = useCafePerformanceStore((s) => s.tab);
  const points = useCafePerformanceStore((s) => s.points);
  const stageTypes = useCafePerformanceStore((s) => s.stageTypes);
  const orderTypes = useCafePerformanceStore((s) => s.orderTypes);
  const categories = useCafePerformanceStore((s) => s.categories);
  const defaults = useCafePerformanceStore((s) => s.defaults);
  const contestConfig = useCafePerformanceStore((s) => s.contestConfig);
  const filters = useCafePerformanceStore((s) => s.filters);
  const appliedFilters = useCafePerformanceStore((s) => s.appliedFilters);
  const screens = useCafePerformanceStore((s) => s.screens);

  const {
    setLoading,
    setBootstrap,
    setFilters,
    setAppliedFilters,
    setTab: setStoreTab,
    setScreenResult,
    resetScreens,
  } = useCafePerformanceStore((s) => ({
    setLoading: s.setLoading,
    setBootstrap: s.setBootstrap,
    setFilters: s.setFilters,
    setAppliedFilters: s.setAppliedFilters,
    setTab: s.setTab,
    setScreenResult: s.setScreenResult,
    resetScreens: s.resetScreens,
  }));

  const { api_laravel } = useApi(module);
  const { api_laravel: api_site_clients } = useApi("site_clients");
  const requestCacheRef = useRef(new Map());
  const employeeRequestRef = useRef(0);
  const employeeRequestKeyRef = useRef("");
  const categoryRequestRef = useRef(0);
  const metricDetailsRequestRef = useRef(0);

  const canViewContest = freshBootstrap && contestConfig?.can_view === true;
  const tabs = CAFE_PERFORMANCE_TABS.filter((item) => item.key !== "contest" || canViewContest);
  const currentTab = tabs.find((item) => item.id === tab) || CAFE_PERFORMANCE_TABS[0];
  const contestPoints = useMemo(
    () => getContestPoints(points, contestConfig),
    [points, contestConfig],
  );
  const currentScreen = screens[currentTab.key];
  const currentMeta = currentScreen?.meta || null;
  const periodPresets = defaults?.period_presets || [];
  const activePeriodLabel =
    currentMeta?.period?.type === filters.period_type
      ? currentMeta?.period?.label
      : filters.period_label;
  const appliedPeriodLabel = buildPeriodLabel(appliedFilters.date_start, appliedFilters.date_end);

  const formatters = useMemo(
    () => ({
      number: (value) => (value == null ? "—" : Number(value).toFixed(2).replace(/\.00$/, "")),
      integer: (value) => (value == null ? "—" : Number(value).toLocaleString("ru-RU")),
      percent: (value) =>
        value == null ? "—" : `${Number(value).toFixed(2).replace(/\.00$/, "")}%`,
      duration: formatTime,
    }),
    [],
  );

  const currentStageName = useMemo(() => {
    const currentStage = stageTypes.find((item) => item.id === appliedFilters.stage_type);
    return currentStage ? getStageTypeLabel(currentStage.id) : "";
  }, [appliedFilters.stage_type, stageTypes]);

  const orderTypeNameMap = useMemo(() => buildOrderTypeNameMap(orderTypes), [orderTypes]);
  const orderDetails = useOrderDetailsModal({
    getOrder: ({ point_id, order_id }) => api_site_clients("get_order", { point_id, order_id }),
    onError: showAlert,
    setLoading,
  });

  const applyContestFilters = useCallback(
    (nextFilters) => {
      setAppliedFilters(nextFilters);
      if (contestBaseKey(nextFilters) !== contestBaseKey(appliedFilters)) {
        resetScreens(
          CAFE_PERFORMANCE_TABS.filter((item) => item.key !== "contest").map((item) => item.key),
        );
      }
    },
    [appliedFilters, setAppliedFilters, resetScreens],
  );

  const contestState = useContestController({
    api: api_laravel,
    config: contestConfig,
    points,
    active: currentTab.key === "contest",
    bootstrapped: bootstrapped && freshBootstrap,
    filters,
    appliedFilters,
    onApplyFilters: applyContestFilters,
  });
  const setTab = useCallback(
    (nextTab) => {
      const target = CAFE_PERFORMANCE_TABS.find((item) => item.id === nextTab);
      if (!target || (target.key === "contest" && !canViewContest)) return;
      if (target.key === "contest" && currentTab.key !== "contest") {
        const nextFilters = scopeContestPoints(clampContestDates(filters), contestPoints);
        const nextApplied = scopeContestPoints(clampContestDates(appliedFilters), contestPoints);
        setFilters({
          ...nextFilters,
          period_label: buildPeriodLabel(nextFilters.date_start, nextFilters.date_end),
        });
        applyContestFilters({
          ...nextApplied,
          period_label: buildPeriodLabel(nextApplied.date_start, nextApplied.date_end),
        });
      }
      setStoreTab(nextTab);
    },
    [
      canViewContest,
      currentTab.key,
      filters,
      appliedFilters,
      contestPoints,
      setFilters,
      applyContestFilters,
      setStoreTab,
    ],
  );
  useEffect(() => {
    if (tab === 5 && !canViewContest) setStoreTab(0);
  }, [tab, canViewContest, setStoreTab]);

  const contestOrderRequest = useRef(0);
  const contestOrderContext = useRef("");
  const contestOrderInput = useRef(null);
  const contestOrderSignature =
    contestState.active &&
    contestState.applied?.version_id == null &&
    !contestState.dirty &&
    contestState.detail.open &&
    contestState.detail.data &&
    !contestState.detail.loading &&
    !contestState.detail.pageLoading &&
    !contestState.detail.error
      ? JSON.stringify([
          contestBaseKey(contestState.applied),
          contestState.applied?.nomination,
          contestState.applied?.employee_id,
          contestState.detail.employee?.point_id,
          contestState.detail.employee?.employee_id,
          contestState.detail.date,
          contestState.detail.page,
          contestState.detail.perPage,
        ])
      : "";
  contestOrderContext.current = contestOrderSignature;
  useEffect(() => {
    contestOrderRequest.current++;
    setContestOrderLoading(false);
    setContestOrderError("");
    setContestOrderOwner(false);
    contestOrderInput.current = null;
    orderDetails.setOpen(false);
    orderDetails.setOrder(null);
    return () => {
      contestOrderRequest.current++;
    };
  }, [contestOrderSignature, orderDetails.setOpen, orderDetails.setOrder]);
  const openContestOrder = useCallback(
    async (input) => {
      const context = contestOrderContext.current;
      if (
        !context ||
        !input?.point_id ||
        !input?.order_id ||
        Number(input.point_id) !== Number(contestState.detail.employee?.point_id)
      )
        return;
      const basis =
        contestState.applied?.nomination === "quality" &&
        Array.isArray(contestState.detail.data?.rows)
          ? contestState.detail.data.rows.flatMap((row) =>
              Array.isArray(row.events) ? row.events : [row],
            )
          : [];
      const qualityEvents = Array.isArray(input.qualityEvents)
        ? input.qualityEvents.filter(
            (event) => basis.includes(event) && Number(event.order_id) === Number(input.order_id),
          )
        : [];
      const managerOrder =
        contestState.applied?.nomination === "manager_speed" &&
        Array.isArray(contestState.detail.data?.rows) &&
        contestState.detail.data.rows.includes(input.managerOrder) &&
        Number(input.managerOrder?.order_id) === Number(input.order_id)
          ? input.managerOrder
          : null;
      if (contestState.applied?.nomination === "manager_speed" && !managerOrder) return;
      const courierBasis =
        contestState.applied?.nomination === "courier"
          ? [
              contestState.detail.data?.rows,
              contestState.detail.data?.events,
              contestState.detail.data?.unclassified_events,
            ].flatMap((rows) => (Array.isArray(rows) ? rows : []))
          : [];
      const courierEvidence = courierBasis.find(
        (row) =>
          Number(row.order_id) === Number(input.order_id) &&
          (!input.courierEvidence || row === input.courierEvidence),
      );
      if (contestState.applied?.nomination === "courier" && !courierEvidence) return;
      const evidence = qualityEvents.length
        ? { contestQualityEvents: qualityEvents }
        : managerOrder
          ? { contestManagerOrder: managerOrder }
          : courierEvidence
            ? { contestCourierEvidence: courierEvidence }
            : {};
      const immediate = qualityEvents.length > 0 || Boolean(managerOrder || courierEvidence);
      const preview = immediate ? { order: { order_id: input.order_id }, ...evidence } : null;
      const requestId = ++contestOrderRequest.current;
      const isCurrent = () =>
        contestOrderRequest.current === requestId && contestOrderContext.current === context;
      setContestOrderLoading(true);
      setContestOrderError("");
      setContestOrderOwner(true);
      contestOrderInput.current = input;
      orderDetails.setOrder(preview);
      orderDetails.setOpen(immediate);
      try {
        const response = await api_site_clients("get_order", {
          point_id: input.point_id,
          order_id: input.order_id,
        });
        if (!isCurrent()) return;
        if (!response?.order) {
          if (immediate) setContestOrderError(response?.text || "Ошибка получения заказа");
          else showAlert(response?.text || "Ошибка получения заказа");
          return;
        }
        const matchesOrder = Number(response.order.order_id) === Number(input.order_id);
        if (immediate && !matchesOrder) {
          setContestOrderError("Ошибка получения заказа");
          return;
        }
        orderDetails.setOrder(immediate && matchesOrder ? { ...response, ...evidence } : response);
        orderDetails.setOpen(true);
      } catch (failure) {
        if (isCurrent()) {
          if (immediate) setContestOrderError("Ошибка получения заказа");
          else showAlert("Ошибка получения заказа");
        }
      } finally {
        if (isCurrent()) setContestOrderLoading(false);
      }
    },
    [
      api_site_clients,
      contestState.applied?.nomination,
      contestState.detail.data,
      contestState.detail.employee?.point_id,
      orderDetails.setOpen,
      orderDetails.setOrder,
      showAlert,
    ],
  );
  const closeOrder = useCallback(() => {
    if (contestOrderOwner) {
      contestOrderRequest.current++;
      contestOrderInput.current = null;
      setContestOrderLoading(false);
      setContestOrderError("");
      setContestOrderOwner(false);
      orderDetails.setOrder(null);
    }
    orderDetails.closeOrder();
  }, [contestOrderOwner, orderDetails.closeOrder, orderDetails.setOrder]);
  const retryContestOrder = useCallback(() => {
    if (contestOrderInput.current) return openContestOrder(contestOrderInput.current);
  }, [openContestOrder]);
  const contest = {
    ...contestState,
    openOrder: openContestOrder,
    orderLoading: contestOrderLoading,
  };

  const loadScreen = useCallback(
    async (tabConfig, activeFilters) => {
      if (tabConfig.key === "contest") return;
      const queryKey = buildQueryKey(tabConfig.key, activeFilters);
      const currentRequest = requestCacheRef.current.get(queryKey);

      if (currentRequest) {
        return currentRequest;
      }

      const request = (async () => {
        const res = await api_laravel(
          tabConfig.method,
          buildRequestPayload(activeFilters, tabConfig.key),
        );
        if (!res?.st) throw new Error(res?.text || "Ошибка загрузки данных");
        setScreenResult(tabConfig.key, res, queryKey);
        return res;
      })();

      requestCacheRef.current.set(queryKey, request);

      try {
        return await request;
      } finally {
        if (requestCacheRef.current.get(queryKey) === request) {
          requestCacheRef.current.delete(queryKey);
        }
      }
    },
    [api_laravel, setScreenResult],
  );

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      try {
        const res = await api_laravel("get_all");
        if (!res?.st) throw new Error(res?.text || "Ошибка загрузки модуля");

        const moduleDefaults = res.defaults || {};
        const nextPeriodPresets = res.period_presets || [];
        const normalizedFilters = {
          ...buildPeriodFilterState(moduleDefaults, nextPeriodPresets),
          point_list: moduleDefaults.point_list || [],
          category_ids: [],
          stage_type: moduleDefaults.stage_type || res.stage_types?.[0]?.id || "",
        };

        const firstTab = CAFE_PERFORMANCE_TABS[0];
        const firstTabResponse = await api_laravel(
          firstTab.method,
          buildRequestPayload(normalizedFilters, firstTab.key),
        );
        if (!firstTabResponse?.st) {
          throw new Error(firstTabResponse?.text || "Ошибка загрузки данных");
        }

        if (cancelled) return;

        setBootstrap({
          moduleName: res?.module_info?.name,
          access: res.access,
          contestConfig: res.contest,
          points: res.points,
          stageTypes: res.stage_types,
          orderTypes: res.order_types,
          categories: res.categories,
          defaults: {
            ...moduleDefaults,
            period_presets: nextPeriodPresets,
          },
          filters: normalizedFilters,
          appliedFilters: normalizedFilters,
        });
        setScreenResult(
          firstTab.key,
          firstTabResponse,
          buildQueryKey(firstTab.key, normalizedFilters),
        );
        setFreshBootstrap(true);
        document.title = res?.module_info?.name || "Эффективность кафе";
      } catch (error) {
        if (!cancelled) showAlert(error?.message || "Ошибка загрузки");
      } finally {
        setLoading(false);
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.title = moduleName || "Эффективность кафе";
  }, [moduleName]);

  useEffect(() => {
    if (!bootstrapped || currentTab.key === "contest") return;

    const expectedQueryKey = buildQueryKey(currentTab.key, appliedFilters);
    if (currentScreen?.queryKey === expectedQueryKey) return;

    let cancelled = false;

    const run = async () => {
      setLoading(true);
      try {
        await loadScreen(currentTab, appliedFilters);
      } catch (error) {
        if (!cancelled) showAlert(error?.message || "Ошибка загрузки");
      } finally {
        setLoading(false);
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [appliedFilters, bootstrapped, currentScreen?.queryKey, currentTab.key]);

  const handleFilterChange = useCallback(
    (key, value) => {
      if (key === "period_type") {
        const nextRelativePeriod =
          currentTab.key === "contest"
            ? buildContestRelativePeriod(value)
            : buildRelativePeriod(value);

        setFilters({
          period_type: value,
          date_start: nextRelativePeriod.date_start,
          date_end: nextRelativePeriod.date_end,
          period_label:
            nextRelativePeriod.period_label ||
            buildPeriodLabel(nextRelativePeriod.date_start, nextRelativePeriod.date_end),
        });
        return;
      }

      if (key === "date_start" || key === "date_end") {
        const nextDateStart = key === "date_start" ? value : filters.date_start;
        const nextDateEnd = key === "date_end" ? value : filters.date_end;

        setFilters({
          [key]: value,
          period_label: buildPeriodLabel(nextDateStart, nextDateEnd),
        });
        return;
      }

      setFilters({ [key]: value });
    },
    [currentTab.key, filters.date_end, filters.date_start, setFilters],
  );

  const handleApply = useCallback(async () => {
    if (currentTab.key === "contest") {
      contestState.apply(filters);
      return;
    }
    if (!filters.point_list?.length) {
      showAlert("Выберите хотя бы одно кафе");
      return;
    }

    if (!filters.period_type || !filters.date_start || !filters.date_end) {
      showAlert("Укажите период");
      return;
    }

    const nextAppliedFilters = {
      ...filters,
    };
    const filtersChanged = JSON.stringify(nextAppliedFilters) !== JSON.stringify(appliedFilters);

    setAppliedFilters(nextAppliedFilters);
    if (filtersChanged) {
      resetScreens(
        CAFE_PERFORMANCE_TABS.filter((item) => item.key !== currentTab.key).map((item) => item.key),
      );
    }

    setLoading(true);
    try {
      await loadScreen(currentTab, nextAppliedFilters);
    } catch (error) {
      showAlert(error?.message || "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  }, [
    appliedFilters,
    currentTab,
    contestState.apply,
    filters,
    loadScreen,
    resetScreens,
    setAppliedFilters,
    setLoading,
    showAlert,
  ]);

  const handleKitchenStageChange = useCallback(
    async (stageType) => {
      if (!stageType || stageType === filters.stage_type) return;

      const nextFilters = {
        ...filters,
        stage_type: stageType,
      };

      setFilters({ stage_type: stageType });
      setAppliedFilters({ stage_type: stageType });

      setLoading(true);
      try {
        await loadScreen(CAFE_PERFORMANCE_TABS[1], nextFilters);
      } catch (error) {
        showAlert(error?.message || "Ошибка загрузки");
      } finally {
        setLoading(false);
      }
    },
    [filters, loadScreen, setAppliedFilters, setFilters, setLoading, showAlert],
  );

  const handleKitchenCategoryChange = useCallback(
    async (categoryIds) => {
      const nextCategoryIds = categoryIds || [];
      const nextFilters = {
        ...filters,
        category_ids: nextCategoryIds,
      };

      setFilters({ category_ids: nextCategoryIds });
      setAppliedFilters({ category_ids: nextCategoryIds });

      setLoading(true);
      try {
        await loadScreen(CAFE_PERFORMANCE_TABS[1], nextFilters);
      } catch (error) {
        showAlert(error?.message || "Ошибка загрузки");
      } finally {
        setLoading(false);
      }
    },
    [filters, loadScreen, setAppliedFilters, setFilters, setLoading, showAlert],
  );

  const loadEmployeeDetails = useCallback(
    async ({ employee, page = 0, perPage = 25 }) => {
      if (!employee?.employee_id) return;

      const pointList =
        (employee?.point_id ? [{ id: employee.point_id }] : null) ||
        (appliedFilters.point_list || []).map((item) => ({ id: item.id }));
      const categoryIds = appliedFilters.category_ids || [];
      const stageType = employee?.stage_type || appliedFilters.stage_type || "";
      const payload = {
        period_type: appliedFilters.period_type || "custom",
        date_start: appliedFilters.date_start || null,
        date_end: appliedFilters.date_end || null,
        point_list: pointList,
        category_ids: categoryIds,
        stage_type: stageType,
        employee_id: employee.employee_id,
        page: page + 1,
        per_page: perPage,
      };
      const requestKey = JSON.stringify(payload);

      if (employeeRequestKeyRef.current === requestKey) return;

      const requestId = employeeRequestRef.current + 1;
      employeeRequestRef.current = requestId;
      employeeRequestKeyRef.current = requestKey;

      setEmployeeDetails({
        open: true,
        loading: true,
        data: null,
        employee,
        page,
        perPage,
      });

      try {
        const res = await api_laravel("get_employee", payload);

        if (!res?.st) throw new Error(res?.text || "Ошибка загрузки сотрудника");
        if (employeeRequestRef.current !== requestId) return;
        employeeRequestKeyRef.current = "";

        setEmployeeDetails({
          open: true,
          loading: false,
          data: res,
          employee,
          page,
          perPage,
        });
      } catch (error) {
        if (employeeRequestRef.current !== requestId) return;
        employeeRequestKeyRef.current = "";

        setEmployeeDetails({
          open: false,
          loading: false,
          data: null,
          employee: null,
          page: 0,
          perPage: 25,
        });
        showAlert(error?.message || "Ошибка загрузки сотрудника");
      }
    },
    [api_laravel, appliedFilters, showAlert],
  );

  const handleOpenEmployee = useCallback(
    async (employee) => {
      await loadEmployeeDetails({ employee });
    },
    [loadEmployeeDetails],
  );

  const handleEmployeePageChange = useCallback(
    async (page, perPage) => {
      await loadEmployeeDetails({
        employee: employeeDetails.employee,
        page,
        perPage,
      });
    },
    [employeeDetails.employee, loadEmployeeDetails],
  );

  const handleCloseKitchenEmployee = useCallback(() => {
    setEmployeeDetails((current) => ({
      ...current,
      open: false,
    }));
  }, []);

  const loadSlaCategoryDetails = useCallback(
    async ({ category, metric, page = 0, perPage = 25 }) => {
      if (!category?.category_id) return;

      const requestId = categoryRequestRef.current + 1;
      categoryRequestRef.current = requestId;

      setSlaCategoryDetails({
        open: true,
        loading: true,
        data: null,
        metric,
        category,
        page,
        perPage,
      });

      try {
        const res = await api_laravel("sla_category_details", {
          period_type: appliedFilters.period_type || "custom",
          date_start: appliedFilters.date_start || null,
          date_end: appliedFilters.date_end || null,
          point_list: (appliedFilters.point_list || []).map((item) => ({ id: item.id })),
          category_id: category.category_id,
          page: page + 1,
          per_page: perPage,
        });

        if (!res?.st) throw new Error(res?.text || "Ошибка загрузки категории");
        if (categoryRequestRef.current !== requestId) return;

        setSlaCategoryDetails({
          open: true,
          loading: false,
          data: res,
          metric,
          category,
          page,
          perPage,
        });
      } catch (error) {
        if (categoryRequestRef.current !== requestId) return;

        setSlaCategoryDetails({
          open: false,
          loading: false,
          data: null,
          metric: null,
          category: null,
          page: 0,
          perPage: 25,
        });
        showAlert(error?.message || "Ошибка загрузки категории");
      }
    },
    [api_laravel, appliedFilters, showAlert],
  );

  const handleOpenSlaCategory = useCallback(
    async (category, metric) => {
      await loadSlaCategoryDetails({ category, metric });
    },
    [loadSlaCategoryDetails],
  );

  const handleSlaCategoryPageChange = useCallback(
    async (page, perPage) => {
      await loadSlaCategoryDetails({
        category: slaCategoryDetails.category,
        metric: slaCategoryDetails.metric,
        page,
        perPage,
      });
    },
    [loadSlaCategoryDetails, slaCategoryDetails.category, slaCategoryDetails.metric],
  );

  const handleCloseSlaCategory = useCallback(() => {
    setSlaCategoryDetails((current) => ({
      ...current,
      open: false,
    }));
  }, []);

  const loadMetricDetails = useCallback(
    async ({
      metric,
      sourceMetric = null,
      orderType = null,
      paginationRowsLabel = null,
      page = 0,
      perPage = 50,
    }) => {
      if (!metric) return;

      const requestId = metricDetailsRequestRef.current + 1;
      metricDetailsRequestRef.current = requestId;

      setMetricDetails({
        open: true,
        loading: true,
        data: null,
        metric,
        sourceMetric,
        orderType,
        paginationRowsLabel,
        page,
        perPage,
      });

      try {
        const res = await api_laravel(orderType ? "order_type_details" : "metric_details", {
          period_type: appliedFilters.period_type || "custom",
          date_start: appliedFilters.date_start || null,
          date_end: appliedFilters.date_end || null,
          point_list: (appliedFilters.point_list || []).map((item) => ({ id: item.id })),
          ...(orderType ? { order_type: orderType } : { metric }),
          page: page + 1,
          per_page: perPage,
        });

        if (!res?.st) throw new Error(res?.text || "Ошибка загрузки детализации");
        if (metricDetailsRequestRef.current !== requestId) return;

        setMetricDetails({
          open: true,
          loading: false,
          data: res,
          metric,
          sourceMetric,
          orderType,
          paginationRowsLabel,
          page,
          perPage,
        });
      } catch (error) {
        if (metricDetailsRequestRef.current !== requestId) return;

        setMetricDetails({
          open: false,
          loading: false,
          data: null,
          metric: null,
          sourceMetric: null,
          orderType: null,
          paginationRowsLabel: null,
          page: 0,
          perPage: 50,
        });
        showAlert(error?.message || "Ошибка загрузки детализации");
      }
    },
    [api_laravel, appliedFilters, showAlert],
  );

  const handleOpenMetricDetails = useCallback(
    async (metric, sourceMetric) => {
      await loadMetricDetails({
        metric,
        sourceMetric,
        paginationRowsLabel:
          metric === "sla_position" || metric === "p50_position" ? "Заказов на странице:" : null,
      });
    },
    [loadMetricDetails],
  );

  const handleOpenOrderTypeDetails = useCallback(
    async (orderType, sourceMetric) => {
      await loadMetricDetails({ metric: "sla_order", sourceMetric, orderType });
    },
    [loadMetricDetails],
  );

  const handleMetricDetailsPageChange = useCallback(
    async (page, perPage) => {
      await loadMetricDetails({
        metric: metricDetails.metric,
        sourceMetric: metricDetails.sourceMetric,
        orderType: metricDetails.orderType,
        paginationRowsLabel: metricDetails.paginationRowsLabel,
        page,
        perPage,
      });
    },
    [
      loadMetricDetails,
      metricDetails.metric,
      metricDetails.orderType,
      metricDetails.paginationRowsLabel,
      metricDetails.sourceMetric,
    ],
  );

  const handleCloseMetricDetails = useCallback(() => {
    setMetricDetails((current) => ({
      ...current,
      open: false,
    }));
  }, []);

  return {
    alert: {
      isOpen: isAlert,
      onClose: closeAlert,
      status: alertStatus,
      text: alertMessage,
    },
    moduleName,
    loading,
    tab: currentTab.id,
    setTab,
    tabs,
    filters,
    appliedFilters,
    contest,
    points: currentTab.key === "contest" ? contestPoints : points,
    categories,
    stageTypes,
    orderTypes,
    periodPresets,
    activePeriodLabel,
    appliedPeriodLabel,
    currentMeta,
    currentStageName,
    orderTypeNameMap,
    formatters,
    screens,
    employeeDetails,
    slaCategoryDetails,
    metricDetails,
    orderDetails: {
      ...orderDetails,
      closeOrder,
      loading: contestOrderOwner && contestOrderLoading,
      error: contestOrderOwner ? contestOrderError : "",
      retry: retryContestOrder,
      open: orderDetails.open && (!contestOrderOwner || Boolean(contestOrderSignature)),
      order: contestOrderOwner && !contestOrderSignature ? null : orderDetails.order,
    },
    handleFilterChange,
    handleApply,
    handleKitchenStageChange,
    handleKitchenCategoryChange,
    handleOpenEmployee,
    handleEmployeePageChange,
    handleCloseKitchenEmployee,
    handleOpenSlaCategory,
    handleCloseSlaCategory,
    handleSlaCategoryPageChange,
    handleOpenMetricDetails,
    handleOpenOrderTypeDetails,
    handleCloseMetricDetails,
    handleMetricDetailsPageChange,
  };
}
