import React from "react";

import dayjs from "dayjs";

import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";

import { MyDatePickerNewViews } from "@/ui/Forms";
import TabPanel from "@/ui/TabPanel/TabPanel";
import { formatDateMin } from "@/src/helpers/ui/formatDate";
import CityCafeAutocomplete2 from "@/ui/CityCafeAutocomplete2";
import ProgressTimeline from "@/components/stat_sale/ProgressTimeline";
import axios from "axios";
import { credentialsConfig, getAuthHeaders } from "@/src/api_new";
import StatSaleYearlyLineChart from "@/components/stat_sale/StatSaleYearlyLineChart";
import StatSalePlanFactLineChart from "@/components/stat_sale/StatSalePlanFactLineChart";
import { formatAccountCoverage, formatAccountNumber } from "./dashboard/dashboardFormat";
import { JacoCompactTabs, JacoSegmentedTabs } from "@/design-system/shared/ui";
import {
  assembleExtraSaleMetrics,
  buildDynamicSaleView,
  buildMetricLineMap,
  indexRowsByPeriod,
  mergeLineMaps,
  SALES_SOURCE_KEYS,
  SALES_SOURCE_LABELS,
  SALES_SOURCE_TABS,
} from "@/components/stat_sale/statSaleDynamicSaleUtils";

const SALES_METRIC_TABS = [
  { id: "orders", label: "Заказы" },
  { id: "rolly", label: "Роллы" },
  { id: "pizza", label: "Пицца" },
  { id: "accounts", label: "Аккаунты" },
  { id: "efficiency", label: "Эффективность" },
  { id: "revenue", label: "Выручка" },
];

const RESOURCE_METHODS = {
  accounts: "get_dynamics_pay_accounts",
  history: "get_dynamics_pay_history",
  sales: "get_data_sale",
  clients: "get_data_clients",
};

const METRIC_RESOURCES = {
  ordersPerActive: ["accounts"],
  efficiency: ["sales"],
  revenue: ["clients", "accounts"],
};

const ANALYTICS_SOURCE_DEFAULTS = {
  orders: "total",
  rolly: "total",
  pizza: "total",
  ordersPerActive: "total",
  efficiency: "total",
  revenue: "total",
  averageCheck: "total",
};

class StatSale_Tab_DynamicSale extends React.Component {
  constructor(props) {
    super(props);

    this.state = {
      date_start: formatDateMin(new Date()),
      date_end: formatDateMin(new Date()),
      data_clients_list: {},
      res: {},
      pizzaArr: [],
      rollyArr: [],
      orderArr: [],
      accountArr: [],
      pizzaLine: {},
      rollyLine: {},
      ordersLine: {},
      annualPlanTotals: {
        orders: null,
        rolly: null,
        pizza: null,
      },
      data_clients_list_cafe: {},
      data_clients_list_kc: {},
      data_clients_list_site: {},
      yearly_totals: null,
      yearly_totals_cafe: null,
      yearly_totals_kc: null,
      yearly_totals_site: null,
      expandedTableYears: {},
      expandedTableMonths: {},
      sourceRows: {
        cafe: { orders: [], rolly: [], pizza: [] },
        kc: { orders: [], rolly: [], pizza: [] },
        site: { orders: [], rolly: [], pizza: [] },
      },
      annualPlanTotalsBySource: {},
      linesBySource: {},
      ordersPerActiveArr: [],
      efficiencyArr: [],
      revenueArr: [],
      averageCheckArr: [],
      ordersPerActiveLine: {},
      efficiencyLine: {},
      revenueLine: {},
      averageCheckLine: {},
      analyticsSources: { ...ANALYTICS_SOURCE_DEFAULTS },
      analyticsResetKey: 0,
      metricTab: "orders",
      headerStickOffset: 48,
      loading: false,
      showOrdersPerActive: false,
      resourceErrors: {},
    };
  }

  changeDateRange(type, data) {
    this.setState({
      [type]: formatDateMin(data),
    });
  }

  /**
   * Конвертирует объект { "2025-1": {...}, "2026-4": {...} }
   * в отсортированный массив по дате
   */
  objectToSortedArray = (obj) => {
    if (!obj || typeof obj !== "object") return [];

    return Object.values(obj).sort((a, b) => {
      if (a.year !== b.year) return parseInt(a.year) - parseInt(b.year);
      return a.month - b.month;
    });
  };

  get_data_clients = async (exp = false) => {
    const { date_start, date_end, point } = this.state;
    const selectedStart = dayjs(date_start).startOf("month");
    const selectedEnd = dayjs(date_end).startOf("month");
    const currentYear = new Date().getFullYear();
    const currentYearStart = dayjs(`${currentYear}-01-01`).startOf("month");
    const currentYearEnd = dayjs(`${currentYear}-12-01`).startOf("month");
    const includesCurrentYear =
      !selectedEnd.isBefore(currentYearStart, "month") &&
      !selectedStart.isAfter(currentYearEnd, "month");
    let requestStart = selectedStart.subtract(1, "month");
    let requestEnd = selectedEnd;

    if (includesCurrentYear) {
      const annualPlanStart = currentYearStart.subtract(1, "month");
      if (requestStart.isAfter(annualPlanStart, "month")) requestStart = annualPlanStart;
      if (requestEnd.isBefore(currentYearEnd, "month")) requestEnd = currentYearEnd;
    }

    if (exp) {
      if (!this.props.canExport || !this.state.res?.st) return;
      try {
        this.setState({ is_load: true });

        const response = await axios.post(
          (process.env.NEXT_PUBLIC_API_URL || "https://apichef2.jacochef.ru/api").replace(
            /\/+$/,
            "",
          ) + "/stat_sale/export_sales_dynamics",
          {
            method: "export_sales_dynamics",
            module: "stat_sale",
            version: 2,
            data: this.state.res,
          },
          {
            ...credentialsConfig,
            responseType: "blob",
            headers: getAuthHeaders({
              "Content-Type": "application/json",
              Accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            }),
            timeout: 30000,
          },
        );

        const contentType = response.headers["content-type"];

        if (contentType && contentType.includes("application/json")) {
          const text = await response.data.text();
          const errorData = JSON.parse(text);
          this.props.openAlert(false, errorData.text || "Ошибка экспорта");
          return;
        }

        if (response.data.size === 0) {
          this.props.openAlert(false, "Ошибка: получен пустой файл");
          return;
        }

        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement("a");
        link.href = url;

        let fileName = `stat_dynamics_${new Date().toISOString().split("T")[0]}.xlsx`;
        const contentDisposition = response.headers["content-disposition"];
        if (contentDisposition) {
          const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
          if (match && match[1]) {
            fileName = match[1].replace(/['"]/g, "");
          }
        }

        link.setAttribute("download", fileName);
        document.body.appendChild(link);
        link.click();

        setTimeout(() => {
          document.body.removeChild(link);
          window.URL.revokeObjectURL(url);
        }, 100);

        this.props.openAlert(true, "Экспорт успешно выполнен");
      } catch (error) {
        console.error("Export error:", error);

        let errorMessage = "Ошибка при экспорте";
        if (error.response && error.response.data) {
          try {
            const text = await error.response.data.text();
            const errorData = JSON.parse(text);
            errorMessage = errorData.text || errorMessage;
          } catch (e) {
            errorMessage = error.message || errorMessage;
          }
        } else {
          errorMessage = error.message || errorMessage;
        }

        this.props.openAlert(false, errorMessage);
      } finally {
        this.setState({ is_load: false });
      }
      return;
    }

    const historyStart = selectedStart.subtract(1, "year");
    if (requestStart.isAfter(historyStart, "month")) requestStart = historyStart;
    const report = {
      params: {
        date_start: requestStart.format("YYYY-MM"),
        date_end: requestEnd.format("YYYY-MM"),
        points: point ?? [],
      },
      dateStart: date_start,
      dateEnd: date_end,
      view: {
        selectedStartIndex: selectedStart.year() * 12 + selectedStart.month(),
        selectedEndIndex: selectedEnd.year() * 12 + selectedEnd.month(),
        currentYear,
        includesCurrentYear,
      },
      responses: {},
      pending: {},
    };

    this.report = report;
    this.setState({ loading: true, res: {}, resourceErrors: {}, showOrdersPerActive: false });
    const res = await this.props.getData(
      "get_dynamics_pay",
      {
        ...report.params,
        include_history: false,
        include_account_metrics: false,
      },
      { background: true },
    );
    if (this.report !== report) return;
    if (!res?.st) {
      this.setState({ loading: false });
      this.props.openAlert(false, res?.text || "Не удалось загрузить динамику продаж");
      return;
    }

    report.pay = res;
    const total = buildDynamicSaleView({ monthMap: res.res, ...report.view });
    const sourceRows = {};
    const annualPlanTotalsBySource = { total: total.annualPlanTotals };
    for (const source of SALES_SOURCE_KEYS) {
      const view = buildDynamicSaleView({ monthMap: res.res_by_source?.[source], ...report.view });
      sourceRows[source] = { orders: view.orders, rolly: view.rolly, pizza: view.pizza };
      annualPlanTotalsBySource[source] = view.annualPlanTotals;
    }
    this.setState(
      (prev) => ({
        res,
        loading: false,
        orderArr: total.orders,
        rollyArr: total.rolly,
        pizzaArr: total.pizza,
        accountArr: total.accounts,
        sourceRows,
        annualPlanTotals: total.annualPlanTotals,
        annualPlanTotalsBySource,
        ...this.buildChartLines(report),
        ordersPerActiveArr: [],
        efficiencyArr: [],
        revenueArr: [],
        averageCheckArr: [],
        ordersPerActiveLine: {},
        efficiencyLine: {},
        revenueLine: {},
        averageCheckLine: {},
        analyticsSources: { ...ANALYTICS_SOURCE_DEFAULTS },
        expandedTableYears: {},
        expandedTableMonths: {},
        analyticsResetKey: prev.analyticsResetKey + 1,
      }),
      () => this.loadMetric(this.state.metricTab),
    );
  };

  componentWillUnmount() {
    this.report = null;
  }

  buildChartLines(report) {
    const { pay, responses } = report;
    const history = responses.history ?? pay;
    const linesFor = (months, fallback) =>
      Object.fromEntries(
        ["orders", "rolly", "pizza"].map((metric) => [
          metric,
          mergeLineMaps(buildMetricLineMap(months, metric), fallback?.[metric]),
        ]),
      );
    const total = linesFor(pay.res, {
      orders: history.orders_line,
      rolly: history.rolly_line,
      pizza: history.pizza_line,
    });
    const linesBySource = Object.fromEntries(
      SALES_SOURCE_KEYS.map((source) => [
        source,
        linesFor(pay.res_by_source?.[source], history.lines_by_source?.[source]),
      ]),
    );
    return {
      ordersLine: total.orders,
      rollyLine: total.rolly,
      pizzaLine: total.pizza,
      linesBySource,
    };
  }

  buildExtraState(report, prev) {
    const { pay, responses, view } = report;
    const accounts = responses.accounts;
    const mergeMonths = (base = {}, additional = {}) =>
      Object.fromEntries(
        Object.entries(base).map(([month, values]) => [month, { ...values, ...additional[month] }]),
      );
    const payRes = accounts
      ? {
          ...pay,
          res: mergeMonths(pay.res, accounts.res),
          res_by_source: Object.fromEntries(
            SALES_SOURCE_KEYS.map((source) => [
              source,
              mergeMonths(pay.res_by_source?.[source], accounts.res_by_source?.[source]),
            ]),
          ),
        }
      : pay;
    const extras = assembleExtraSaleMetrics({
      payRes,
      clientsRes: responses.clients,
      saleRes: responses.sales,
      ...view,
    });
    const next = { sourceRows: {}, linesBySource: {} };
    for (const source of SALES_SOURCE_KEYS) {
      next.sourceRows[source] = { ...prev.sourceRows[source] };
      next.linesBySource[source] = { ...prev.linesBySource[source] };
    }
    for (const [metric, rows] of Object.entries(extras.rows)) {
      next[metric + "Arr"] = rows.total;
      next[metric + "Line"] = extras.lines[metric].total;
      for (const source of SALES_SOURCE_KEYS) {
        next.sourceRows[source][metric] = rows.sources[source];
        next.linesBySource[source][metric] = extras.lines[metric].sources[source];
      }
    }
    return next;
  }

  loadResource = (key) => {
    const report = this.report;
    if (!report?.pay || report.responses[key]) return;
    if (report.pending[key]) return report.pending[key];
    this.setState((prev) => ({ resourceErrors: { ...prev.resourceErrors, [key]: null } }));
    const { date_start, date_end, points } = report.params;
    const params =
      key === "clients" || key === "sales"
        ? { date_start, date_end, point: points }
        : key === "history"
          ? { points }
          : report.params;
    report.pending[key] = (async () => {
      try {
        const res = await this.props.getData(RESOURCE_METHODS[key], params, { background: true });
        if (this.report !== report) return;
        if (!res?.st) throw new Error(res?.text || "Не удалось загрузить данные");
        report.responses[key] = res;
        this.setState((prev) => {
          if (this.report !== report) return null;
          if (key !== "history") return this.buildExtraState(report, prev);
          const lines = this.buildChartLines(report);
          for (const source of SALES_SOURCE_KEYS) {
            lines.linesBySource[source] = {
              ...prev.linesBySource[source],
              ...lines.linesBySource[source],
            };
          }
          return lines;
        });
      } catch (error) {
        if (this.report === report)
          this.setState((prev) => ({
            resourceErrors: {
              ...prev.resourceErrors,
              [key]: error.message || "Не удалось загрузить данные",
            },
          }));
      } finally {
        delete report.pending[key];
      }
    })();
    return report.pending[key];
  };

  loadHistory = () => this.loadResource("history");

  loadMetric = (metric) => Promise.all((METRIC_RESOURCES[metric] ?? []).map(this.loadResource));

  changeMetric = (metric) => {
    this.setState({ metricTab: metric });
    return this.loadMetric(metric);
  };

  toggleOrdersPerActive = () => {
    const show = !this.state.showOrdersPerActive;
    this.setState({ showOrdersPerActive: show });
    if (show) return this.loadResource("accounts");
  };

  renderPending(keys) {
    const missing = keys.filter((key) => !this.report?.responses[key]);
    if (!missing.length) return null;
    const error = missing.map((key) => this.state.resourceErrors[key]).find(Boolean);
    return (
      <Grid
        size={12}
        role="status"
      >
        <Typography color="text.secondary">{error || "Загрузка данных…"}</Typography>
        {error && <Button onClick={() => missing.forEach(this.loadResource)}>Повторить</Button>}
      </Grid>
    );
  }

  changePoints(data, event, value) {
    this.setState({
      [data]: value,
    });
  }

  getYearGroups(rows) {
    const groups = rows.reduce((acc, row) => {
      const fallbackYear = String(row.periodKey ?? "").split("-")[0];
      const year = row.year || fallbackYear || "Без года";
      if (!acc[year]) acc[year] = [];
      acc[year].push(row);
      return acc;
    }, {});

    return Object.entries(groups)
      .map(([year, items]) => ({ year, items }))
      .sort((a, b) => {
        const yearA = Number(a.year);
        const yearB = Number(b.year);
        if (!Number.isFinite(yearA) || !Number.isFinite(yearB))
          return String(a.year).localeCompare(String(b.year));
        return yearA - yearB;
      });
  }

  getDefaultExpandedYear(groups) {
    if (!groups.length) return null;

    return groups.reduce((maxYear, group) => {
      const current = Number(group.year);
      const max = Number(maxYear);
      if (!Number.isFinite(current) || !Number.isFinite(max)) return maxYear;
      return current > max ? group.year : maxYear;
    }, groups[0].year);
  }

  isYearExpanded(tableKey, year, groups) {
    if (groups.length === 1) return true;

    const tableYears = this.state.expandedTableYears?.[tableKey] ?? {};
    if (Object.prototype.hasOwnProperty.call(tableYears, year)) return tableYears[year];

    return year === this.getDefaultExpandedYear(groups);
  }

  toggleYear(tableKey, year, groups) {
    if (groups.length === 1) return;

    this.setState((prevState) => {
      const tableYears = prevState.expandedTableYears?.[tableKey] ?? {};
      return {
        expandedTableYears: {
          ...prevState.expandedTableYears,
          [tableKey]: {
            ...tableYears,
            [year]: !this.isYearExpanded(tableKey, year, groups),
          },
        },
      };
    });
  }

  isMonthExpanded(tableKey, periodKey) {
    return Boolean(this.state.expandedTableMonths?.[`${tableKey}:${periodKey}`]);
  }

  toggleMonth(tableKey, periodKey) {
    const key = `${tableKey}:${periodKey}`;
    this.setState((prevState) => ({
      expandedTableMonths: {
        ...prevState.expandedTableMonths,
        [key]: !prevState.expandedTableMonths?.[key],
      },
    }));
  }

  changeAnalyticsSource(_metric, source) {
    this.setState((prevState) => ({
      analyticsSources: Object.keys(prevState.analyticsSources).reduce((sources, metric) => {
        sources[metric] = source;
        return sources;
      }, {}),
    }));
  }

  measureHeaderRow = (node) => {
    if (!node) return;

    const height = Math.round(node.getBoundingClientRect().height);
    if (height > 0 && Math.abs(height - this.state.headerStickOffset) > 1) {
      this.setState({ headerStickOffset: height });
    }
  };

  renderPizzaTable(pizzaArr, title, options = {}) {
    const {
      planFulfillment = false,
      tableKey = title,
      showFactYoY = true,
      showCoverage = false,
      preserveAccountPercentDecimals = false,
      sourceRows = null,
      headerContent = null,
      quantityDecimals,
      formatFact,
      roundDynamics = false,
      quantityHeader = "Кол-во, шт",
      dynamicsHeader = "Динамика, шт",
    } = options;
    const getSafeNumber = (value) => {
      const parsed = Number(String(value ?? "").replace(",", "."));
      return Number.isFinite(parsed) ? parsed : 0;
    };
    const formatQuantity = (value) => {
      if (value === null || value === undefined || value === "") return "";

      const numericValue = getSafeNumber(value);
      if (quantityDecimals === 0 && Math.abs(numericValue) < 0.5) return "0";

      return numericValue
        .toLocaleString("ru-RU", {
          minimumFractionDigits: 0,
          maximumFractionDigits: quantityDecimals,
        })
        .replace(/\s/g, " ");
    };
    const planCandidates = [
      ...pizzaArr,
      ...SALES_SOURCE_KEYS.flatMap((source) =>
        Array.isArray(sourceRows?.[source]) ? sourceRows[source] : [],
      ),
    ];
    const showPlan =
      options.showPlan ??
      planCandidates.some(
        (row) => row?.planQty !== null && row?.planQty !== undefined && row?.planQty !== "",
      );
    const showFactLoad = showPlan;
    const hasPlanFact =
      showPlan && pizzaArr.some((row) => row.planFact !== null && row.planFact !== undefined);
    const yearGroups = this.getYearGroups(pizzaArr);
    const factColumnCount =
      1 +
      (showCoverage ? 1 : 0) +
      (showFactYoY ? 1 : 0) +
      2 +
      (showFactLoad ? 1 : 0) +
      (hasPlanFact ? 1 : 0);
    const planColumnCount = showPlan ? (planFulfillment ? 1 : 2) : 0;
    const columnCount = 1 + planColumnCount + factColumnCount;

    const formatPercent = (value) => {
      const numericValue = getSafeNumber(value);

      return preserveAccountPercentDecimals
        ? String(Number(numericValue.toFixed(2)))
        : String(Math.round(numericValue));
    };
    const renderColoredValue = (value, { threshold = 0, formatter = formatPercent } = {}) => {
      if (value === null || value === undefined || value === "") {
        return (
          <Typography
            component="span"
            sx={{ color: "text.secondary", fontWeight: 700, fontSize: "0.85rem" }}
          >
            —
          </Typography>
        );
      }

      return (
        <Typography
          component="span"
          sx={{
            color:
              threshold === 0 && getSafeNumber(value) === 0
                ? "text.secondary"
                : getSafeNumber(value) >= threshold
                  ? "success.main"
                  : "error.main",
            fontWeight: 700,
            fontSize: "0.85rem",
          }}
        >
          {formatter(value)}
        </Typography>
      );
    };
    const sourceRowsByPeriod = sourceRows
      ? SALES_SOURCE_KEYS.reduce((result, source) => {
          result[source] = indexRowsByPeriod(sourceRows[source] ?? []);
          return result;
        }, {})
      : null;
    const hasSourceRows = sourceRowsByPeriod
      ? SALES_SOURCE_KEYS.some((source) => Object.keys(sourceRowsByPeriod[source] ?? {}).length > 0)
      : false;

    const cellSx = {
      border: "1px solid #e0e0e0",
      textAlign: "center",
      fontWeight: "bold",
      fontSize: "0.8rem",
      backgroundColor: "#fafafa",
      padding: "12px 8px",
    };

    const bodyCellSx = {
      border: "1px solid #e0e0e0",
      textAlign: "center",
      fontSize: "0.85rem",
      padding: "10px 8px",
      transition: "background-color 0.2s ease",
    };

    if (!pizzaArr.length && !headerContent) return null;

    const headerStickOffset = this.state.headerStickOffset;
    const stickyHeadSx = (backgroundColor, row = 1) => ({
      ...cellSx,
      backgroundColor,
      position: "sticky",
      top: row === 1 ? 0 : Math.max(headerStickOffset - 1, 0),
      zIndex: row === 1 ? 5 : 4,
      backgroundClip: "padding-box",
    });

    const renderDataRow = (row, index, rowOptions = {}) => {
      const { source = null, expanded = false } = rowOptions;
      const isSourceRow = Boolean(source);
      const canExpand = !isSourceRow && hasSourceRows;
      const rowBackground = isSourceRow ? "#f7f9fc" : index % 2 === 0 ? "#fafafa" : "white";
      const delta = row.factDynQty;
      // Разность двух сотых может оказаться 0.4999999999999998 вместо 0.50.
      const displayedDelta =
        roundDynamics && delta != null
          ? Math.sign(delta) * Math.round(Math.round(Math.abs(delta) * 100) / 100)
          : delta;

      return (
        <TableRow
          key={`${row.periodKey ?? `${row.month}-${index}`}-${source ?? "total"}`}
          sx={{
            "&:hover": {
              backgroundColor: "#f5f5f5",
              "& .MuiTableCell-root": {
                backgroundColor: "#f5f5f5",
              },
            },
          }}
        >
          <TableCell
            component="th"
            scope="row"
            sx={{
              ...bodyCellSx,
              fontWeight: "bold",
              backgroundColor: rowBackground,
              color: isSourceRow ? "primary.main" : "text.primary",
              textAlign: "left",
              pl: isSourceRow ? 6 : canExpand ? 0.5 : 2,
            }}
          >
            {isSourceRow ? (
              SALES_SOURCE_LABELS[source]
            ) : (
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                {canExpand ? (
                  <IconButton
                    size="small"
                    onClick={() => this.toggleMonth(tableKey, row.periodKey)}
                    aria-label={`${expanded ? "Свернуть" : "Развернуть"} источники за ${row.month}`}
                    aria-expanded={expanded}
                  >
                    {expanded ? <KeyboardArrowDownIcon /> : <KeyboardArrowRightIcon />}
                  </IconButton>
                ) : null}
                <Typography
                  component="span"
                  sx={{ fontWeight: 700, fontSize: "inherit" }}
                >
                  {row.month}
                </Typography>
              </Box>
            )}
          </TableCell>
          {showPlan && (
            <TableCell
              sx={{
                ...bodyCellSx,
                fontWeight: "500",
                backgroundColor: rowBackground,
              }}
            >
              {formatQuantity(row.planQty)}
            </TableCell>
          )}
          {showPlan && !planFulfillment && (
            <TableCell
              sx={{
                ...bodyCellSx,
                backgroundColor: rowBackground,
              }}
            >
              <Typography
                component="span"
                sx={{ color: "primary.main", fontWeight: 700, fontSize: "0.85rem" }}
              >
                {formatPercent(row.planLoad)}
              </Typography>
            </TableCell>
          )}
          <TableCell
            sx={{
              ...bodyCellSx,
              fontWeight: "500",
              backgroundColor: rowBackground,
            }}
          >
            {(formatFact ?? formatQuantity)(row.factQty)}
          </TableCell>
          {showCoverage && (
            <TableCell sx={{ ...bodyCellSx, backgroundColor: rowBackground }}>
              {formatAccountCoverage(row.coverage)}
            </TableCell>
          )}
          {showFactYoY && (
            <TableCell
              sx={{
                ...bodyCellSx,
                backgroundColor: rowBackground,
              }}
            >
              {renderColoredValue(row.factYoYPct)}
            </TableCell>
          )}
          <TableCell
            sx={{
              ...bodyCellSx,
              backgroundColor: rowBackground,
            }}
          >
            {renderColoredValue(row.factDynPct)}
          </TableCell>
          <TableCell
            sx={{
              ...bodyCellSx,
              backgroundColor: rowBackground,
            }}
          >
            {renderColoredValue(displayedDelta, { formatter: formatQuantity })}
          </TableCell>
          {showFactLoad && (
            <TableCell
              sx={{
                ...bodyCellSx,
                backgroundColor: rowBackground,
              }}
            >
              {planFulfillment ? (
                renderColoredValue(row.planLoad, { threshold: 100 })
              ) : (
                <Typography
                  component="span"
                  sx={{ color: "primary.main", fontWeight: 700, fontSize: "0.85rem" }}
                >
                  {formatPercent(row.factLoad)}
                </Typography>
              )}
            </TableCell>
          )}
          {hasPlanFact && (
            <TableCell
              sx={{
                ...bodyCellSx,
                backgroundColor: rowBackground,
              }}
            >
              {renderColoredValue(row.planFact, { threshold: 100 })}
            </TableCell>
          )}
        </TableRow>
      );
    };

    return (
      <Grid
        size={{ xs: 12, sm: 12 }}
        sx={{ mt: 3, mb: 5 }}
      >
        <Paper
          sx={{
            margin: "20px auto",
            borderRadius: "12px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            overflow: "hidden",
            "& .MuiTableCell-root": {
              borderColor: "#e0e0e0",
            },
          }}
        >
          {headerContent ?? (
            <Typography
              variant="h6"
              sx={{
                p: 2,
                fontWeight: "bold",
                textAlign: "left",
                borderBottom: "2px solid #f0f0f0",
              }}
            >
              {title}
            </Typography>
          )}
          {pizzaArr.length ? (
            <TableContainer
              sx={{
                maxHeight: "calc(100vh - 320px)",
                overflow: "auto",
              }}
            >
              <Table
                stickyHeader
                sx={{ minWidth: 650, borderCollapse: "separate", borderSpacing: 0 }}
                aria-label="food table"
              >
                <TableHead>
                  <TableRow ref={this.measureHeaderRow}>
                    <TableCell
                      rowSpan={2}
                      sx={stickyHeadSx("#fafafa", 1)}
                    >
                      Период
                    </TableCell>
                    {showPlan && (
                      <TableCell
                        colSpan={planFulfillment ? 1 : 2}
                        sx={stickyHeadSx("#e8f5e9", 1)}
                      >
                        План
                      </TableCell>
                    )}
                    <TableCell
                      colSpan={factColumnCount}
                      sx={stickyHeadSx("#fff3e0", 1)}
                    >
                      Факт
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    {showPlan && (
                      <TableCell sx={stickyHeadSx("#fafafa", 2)}>{quantityHeader}</TableCell>
                    )}
                    {showPlan && !planFulfillment && (
                      <TableCell sx={stickyHeadSx("#fafafa", 2)}>Загрузка, %</TableCell>
                    )}
                    <TableCell sx={stickyHeadSx("#fafafa", 2)}>{quantityHeader}</TableCell>
                    {showCoverage && (
                      <TableCell
                        sx={stickyHeadSx("#fafafa", 2)}
                        title="Доля заказов с найденным аккаунтом. При охвате ниже 5% среднее скрыто."
                      >
                        Охват, %
                      </TableCell>
                    )}
                    {showFactYoY && (
                      <TableCell sx={stickyHeadSx("#fafafa", 2)}>Динамика г/г, %</TableCell>
                    )}
                    <TableCell sx={stickyHeadSx("#fafafa", 2)}>Динамика м/м, %</TableCell>
                    <TableCell sx={stickyHeadSx("#fafafa", 2)}>{dynamicsHeader}</TableCell>
                    {showFactLoad && (
                      <TableCell sx={stickyHeadSx("#fafafa", 2)}>
                        {planFulfillment ? "План/Факт, %" : "Загрузка, %"}
                      </TableCell>
                    )}
                    {hasPlanFact && (
                      <TableCell sx={stickyHeadSx("#fafafa", 2)}>План/Факт, %</TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {yearGroups.map((group) => {
                    const expanded = this.isYearExpanded(tableKey, group.year, yearGroups);

                    return (
                      <React.Fragment key={`${tableKey}-${group.year}`}>
                        <TableRow
                          hover={yearGroups.length > 1}
                          onClick={() => this.toggleYear(tableKey, group.year, yearGroups)}
                          sx={{
                            cursor: yearGroups.length > 1 ? "pointer" : "default",
                            "& .MuiTableCell-root": {
                              backgroundColor: "#f5f5f5",
                            },
                          }}
                        >
                          <TableCell
                            colSpan={columnCount}
                            sx={{
                              ...bodyCellSx,
                              padding: "8px 12px",
                              textAlign: "left",
                            }}
                          >
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                              {yearGroups.length > 1 ? (
                                <IconButton
                                  size="small"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    this.toggleYear(tableKey, group.year, yearGroups);
                                  }}
                                  aria-label={`${expanded ? "Свернуть" : "Развернуть"} ${group.year} год`}
                                  aria-expanded={expanded}
                                >
                                  {expanded ? (
                                    <KeyboardArrowDownIcon />
                                  ) : (
                                    <KeyboardArrowRightIcon />
                                  )}
                                </IconButton>
                              ) : null}
                              <Typography sx={{ fontWeight: 700 }}>{group.year} год</Typography>
                              <Typography
                                variant="caption"
                                sx={{ color: "text.secondary" }}
                              >
                                {group.items.length} мес.
                              </Typography>
                            </Box>
                          </TableCell>
                        </TableRow>
                        {expanded
                          ? group.items.map((row, index) => {
                              const monthExpanded = this.isMonthExpanded(tableKey, row.periodKey);

                              return (
                                <React.Fragment key={`${tableKey}-${row.periodKey}`}>
                                  {renderDataRow(row, index, { expanded: monthExpanded })}
                                  {monthExpanded && sourceRowsByPeriod
                                    ? SALES_SOURCE_KEYS.map((source) => {
                                        const sourceRow =
                                          sourceRowsByPeriod[source]?.[row.periodKey];
                                        return sourceRow
                                          ? renderDataRow(sourceRow, index, { source })
                                          : null;
                                      })
                                    : null}
                                </React.Fragment>
                              );
                            })
                          : null}
                      </React.Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Typography sx={{ p: 3, color: "text.secondary" }}>
              Нет данных за выбранный период
            </Typography>
          )}
        </Paper>
      </Grid>
    );
  }

  renderSalesMetric({
    metric,
    title,
    totalRows,
    totalLine,
    yearlyTitle,
    planFactTitle,
    progressTitle,
    tableOptions = {},
    headerContent = null,
    valueSuffix = "шт",
    valueDecimals = 0,
    showProgress = true,
  }) {
    const { analyticsResetKey, analyticsSources, annualPlanTotalsBySource, linesBySource } =
      this.state;
    const selectedSource = analyticsSources[metric] ?? "total";
    const selectedRows =
      selectedSource === "total"
        ? totalRows
        : (this.state.sourceRows?.[selectedSource]?.[metric] ?? []);
    const selectedLine =
      selectedSource === "total" ? totalLine : (linesBySource?.[selectedSource]?.[metric] ?? {});
    const annualPlanTotal = annualPlanTotalsBySource?.[selectedSource]?.[metric] ?? null;
    const hasPlan = selectedRows.some(
      (row) => row?.planQty !== null && row?.planQty !== undefined && row?.planQty !== "",
    );
    const hasChartRows = hasPlan || selectedRows.some((row) => row.factQty != null);
    const hasRemoteHistory = ["orders", "rolly", "pizza"].includes(metric);
    const hasYearlyChart = hasRemoteHistory || Object.keys(selectedLine).length > 0;
    const hasChartData = hasChartRows || hasYearlyChart;
    const tableSourceRows = SALES_SOURCE_KEYS.reduce((result, source) => {
      result[source] = this.state.sourceRows?.[source]?.[metric] ?? [];
      return result;
    }, {});

    return (
      <>
        {this.renderPizzaTable(totalRows, title, {
          ...tableOptions,
          tableKey: metric,
          sourceRows: tableSourceRows,
          headerContent,
        })}
        {totalRows.length ? (
          <Grid size={{ xs: 12 }}>
            <Box sx={{ width: { xs: "100%", sm: 520 }, maxWidth: "100%", mx: "auto" }}>
              <JacoSegmentedTabs
                value={selectedSource}
                onChange={(_event, source) => this.changeAnalyticsSource(metric, source)}
                items={SALES_SOURCE_TABS}
                size="compact"
                aria-label={`Источник: ${title.toLowerCase()}`}
              />
            </Box>
          </Grid>
        ) : null}
        {hasYearlyChart ? (
          <StatSaleYearlyLineChart
            rawData={selectedLine}
            title={yearlyTitle}
            dateStart={this.report.dateStart}
            dateEnd={this.report.dateEnd}
            onExpand={hasRemoteHistory ? this.loadHistory : undefined}
            historyPending={hasRemoteHistory && !this.report.responses.history}
            historyError={hasRemoteHistory && this.state.resourceErrors.history}
            collapsible
            defaultExpanded={false}
            resetKey={analyticsResetKey}
            valueSuffix={valueSuffix}
            valueDecimals={valueDecimals}
          />
        ) : null}
        {hasChartRows ? (
          <StatSalePlanFactLineChart
            data={selectedRows}
            title={planFactTitle}
            resetKey={analyticsResetKey}
            valueSuffix={valueSuffix}
            valueDecimals={valueDecimals}
          />
        ) : null}
        {!hasChartData ? (
          <Grid size={{ xs: 12 }}>
            <Paper
              variant="outlined"
              sx={{
                maxWidth: 900,
                mx: "auto",
                my: 3,
                p: 3,
                borderRadius: "12px",
                borderColor: "#e0e0e0",
                textAlign: "center",
              }}
            >
              <Typography sx={{ color: "text.secondary" }}>
                Нет данных для графиков по источнику «{SALES_SOURCE_LABELS[selectedSource]}»
              </Typography>
            </Paper>
          </Grid>
        ) : null}
        {showProgress && hasPlan && selectedRows.length ? (
          <Grid size={{ xs: 12 }}>
            <Box sx={{ width: { xs: "100%", md: "66.6667%" }, mx: "auto", mt: 1, mb: 5 }}>
              <ProgressTimeline
                data={selectedRows}
                title={progressTitle}
                cumulative
                annualPlanTotal={annualPlanTotal}
                resetKey={analyticsResetKey}
              />
            </Box>
          </Grid>
        ) : null}
      </>
    );
  }

  renderMetricHeader() {
    return (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          borderBottom: "2px solid #f0f0f0",
          pr: 2,
        }}
      >
        <JacoCompactTabs
          value={this.state.metricTab}
          onChange={(_event, value) => this.changeMetric(value)}
          items={SALES_METRIC_TABS}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Показатель динамики продаж"
          sx={{ minHeight: 56, px: 1, minWidth: 0 }}
          tabSx={{
            minHeight: 56,
            px: 2,
            fontSize: "1.125rem",
            fontWeight: 700,
          }}
        />
      </Box>
    );
  }

  renderActiveSalesMetric() {
    const headerContent = this.renderMetricHeader();
    const { metricTab, accountArr } = this.state;
    const pending = this.renderPending(METRIC_RESOURCES[metricTab] ?? []);
    if (pending) {
      return (
        <>
          <Grid size={12}>{headerContent}</Grid>
          {pending}
        </>
      );
    }

    if (metricTab === "rolly") {
      return this.renderSalesMetric({
        metric: "rolly",
        title: "Роллы",
        totalRows: this.state.rollyArr,
        totalLine: this.state.rollyLine,
        yearlyTitle: "Динамика роллов по годам",
        planFactTitle: "План / Факт — Роллы",
        progressTitle: "Выполнение плана по роллам",
        headerContent,
      });
    }

    if (metricTab === "pizza") {
      return this.renderSalesMetric({
        metric: "pizza",
        title: "Пицца",
        totalRows: this.state.pizzaArr,
        totalLine: this.state.pizzaLine,
        yearlyTitle: "Динамика пиццы по годам",
        planFactTitle: "План / Факт — Пицца",
        progressTitle: "Выполнение плана по пицце",
        headerContent,
      });
    }

    if (metricTab === "efficiency") {
      return this.renderSalesMetric({
        metric: "efficiency",
        title: "Эффективность",
        totalRows: this.state.efficiencyArr,
        totalLine: this.state.efficiencyLine,
        yearlyTitle: "Эффективность по годам",
        planFactTitle: "Динамика эффективности",
        progressTitle: "Выполнение плана по эффективности",
        valueSuffix: "%",
        valueDecimals: 2,
        showProgress: false,
        tableOptions: {
          quantityDecimals: 0,
          quantityHeader: "Эффект-ть, %",
          dynamicsHeader: "Динамика, п.п.",
        },
        headerContent,
      });
    }

    if (metricTab === "revenue") {
      return (
        <>
          {this.renderSalesMetric({
            metric: "revenue",
            title: "Выручка",
            totalRows: this.state.revenueArr,
            totalLine: this.state.revenueLine,
            yearlyTitle: "Выручка по годам",
            planFactTitle: "Динамика выручки",
            progressTitle: "Выполнение плана по выручке",
            valueSuffix: "руб",
            tableOptions: {
              quantityHeader: "Сумма, руб",
              dynamicsHeader: "Динамика, руб",
            },
            headerContent,
          })}
          {this.renderSalesMetric({
            metric: "averageCheck",
            title: "Средний чек",
            totalRows: this.state.averageCheckArr,
            totalLine: this.state.averageCheckLine,
            yearlyTitle: "Средний чек по годам",
            planFactTitle: "Динамика среднего чека",
            progressTitle: "Выполнение плана по среднему чеку",
            valueSuffix: "руб",
            showProgress: false,
            tableOptions: {
              quantityHeader: "Чек, руб",
              dynamicsHeader: "Динамика, руб",
            },
          })}
        </>
      );
    }

    if (metricTab === "accounts") {
      return (
        <>
          {this.renderPizzaTable(accountArr, "Аккаунты", {
            planFulfillment: true,
            showFactYoY: false,
            preserveAccountPercentDecimals: true,
            headerContent,
          })}
          {accountArr.length ? (
            <Grid size={{ xs: 12, sm: 12 }}>
              <Box sx={{ width: { xs: "100%", md: "66.6667%" }, mx: "auto", mt: 1, mb: 5 }}>
                <ProgressTimeline
                  data={accountArr}
                  title="Выполнение плана по аккаунтам"
                  resetKey={this.state.analyticsResetKey}
                />
              </Box>
            </Grid>
          ) : null}
        </>
      );
    }

    return (
      <>
        {this.renderSalesMetric({
          metric: "orders",
          title: "Заказы",
          totalRows: this.state.orderArr,
          totalLine: this.state.ordersLine,
          yearlyTitle: "Динамика заказов по годам",
          planFactTitle: "План / Факт — Заказы",
          progressTitle: "Выполнение плана по заказам",
          tableOptions: { planFulfillment: true },
          headerContent,
        })}
        <Grid size={12}>
          <Button
            onClick={this.toggleOrdersPerActive}
            aria-expanded={this.state.showOrdersPerActive}
          >
            {this.state.showOrdersPerActive ? "Скрыть" : "Показать"} заказы на активный аккаунт
          </Button>
        </Grid>
        {this.state.showOrdersPerActive &&
          (this.renderPending(METRIC_RESOURCES.ordersPerActive) ||
            this.renderSalesMetric({
              metric: "ordersPerActive",
              title: "Заказы на активный аккаунт",
              totalRows: this.state.ordersPerActiveArr,
              totalLine: this.state.ordersPerActiveLine,
              yearlyTitle: "Заказы на активный аккаунт по годам",
              planFactTitle: "Динамика среднего количества заказов",
              progressTitle: "Выполнение плана по среднему количеству заказов",
              valueSuffix: "",
              valueDecimals: 2,
              showProgress: false,
              tableOptions: {
                quantityDecimals: 0,
                formatFact: formatAccountNumber,
                showCoverage: true,
                roundDynamics: true,
                quantityHeader: "Значение",
                dynamicsHeader: "Динамика",
              },
            }))}
      </>
    );
  }

  render() {
    const { activeTab } = this.props;
    const { loading } = this.state;

    return (
      <Grid
        style={{ paddingTop: 0 }}
        size={{ xs: 12, sm: 12 }}
      >
        <TabPanel
          value={activeTab}
          index={3}
          id="dynamics"
        >
          <Grid
            container
            spacing={3}
          >
            <Grid size={{ xs: 12, sm: 3 }}>
              <CityCafeAutocomplete2
                label="Кафе"
                withAll
                withAllSelected
                points={this.props.points}
                value={this.state.point}
                onChange={(event, value) => this.changePoints("point", event, event)}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <MyDatePickerNewViews
                label="Дата от"
                views={["month", "year"]}
                value={this.state.date_start}
                func={this.changeDateRange.bind(this, "date_start")}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <MyDatePickerNewViews
                label="Дата до"
                views={["month", "year"]}
                value={this.state.date_end}
                func={this.changeDateRange.bind(this, "date_end")}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <Button
                variant="contained"
                onClick={() => this.get_data_clients()}
                disabled={loading}
              >
                {loading ? "Загрузка..." : "Показать"}
              </Button>
            </Grid>
            {this.state.res?.st ? this.renderActiveSalesMetric() : null}
          </Grid>
        </TabPanel>
      </Grid>
    );
  }
}

export default StatSale_Tab_DynamicSale;
