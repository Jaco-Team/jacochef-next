"use client";

import { useEffect, useRef, useState } from "react";
import {
  Box,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  Tab,
  Tabs,
  TableRow,
  TableSortLabel,
  Typography,
} from "@mui/material";
import { JacoAlert, JacoAutocomplete, JacoButton } from "@/design-system/shared/ui";
import { CP_SPACE } from "../layout";
import SectionCard from "../components/SectionCard";
import MetricLabel from "../components/MetricLabel";
import { uiTableColors, uiTypography } from "@/design-system/shared/tokens";
import {
  contestBaseKey,
  CONTEST_PERIOD,
  contestCalculatedPeriod,
  contestEmployeeName,
  contestHoursShortfall,
  contestParticipationMonths,
  COURIER_TIME_RATINGS,
  courierTimeContest,
  formatContestDuration,
  formatContestNumber,
  formatContestWorkload,
  getContestMetrics,
} from "../contest/model";
import ContestMeta, {
  ContestStatus,
  ContestReasonList,
  ContestEmployeeIssues,
  contestCalculationItems,
  contestIndividualReason,
  contestPeriodLabel,
  contestResultStatus,
} from "../contest/ContestMeta";
import ContestDetailsModal from "../components/ContestDetailsModal";
import ContestToolbar, { ContestNavigation, ContestSwitcher } from "../contest/ContestToolbar";
import ContestPodium from "../contest/ContestPodium";
import styles from "../contest/ContestPodium.module.css";
import ContestVersions from "../contest/ContestVersions";
import {
  KITCHEN_METRIC_HELP,
  kitchenCommonWarnings,
  kitchenRowReason,
} from "../contest/kitchenPresentation";
import {
  QUALITY_METRIC_HELP,
  qualityAdmissionLabel,
  qualityHumanWarnings,
  qualityPersonalIssues,
  qualityReason,
} from "../contest/qualityPresentation";
import { MANAGER_METRIC_HELP, managerReason } from "../contest/managerPresentation";
import {
  courierPendingReason,
  courierPersonalIssues,
  courierReason,
  isCourierCoverageWarning,
} from "../contest/courierPresentation";

export function ContestMetric({ value, format, metricKey }) {
  if (metricKey === "workload_min_per_hour") return formatContestWorkload(value);
  if (format === "duration") return formatContestDuration(value);
  return formatContestNumber(value, format === "integer" ? 0 : 2);
}

function pointDiagnostics(meta, point, rows) {
  const employees = new Set(
    rows
      .filter((row) => String(row.point_id) === String(point.point_id))
      .map((row) => String(row.employee_id)),
  );
  const employeeIssues = new Map();
  const warnings = [];
  const commonWarnings = [];
  const entries = [
    ...(Array.isArray(point.warnings) ? point.warnings : []).map((warning) => ({
      warning,
      scoped: true,
    })),
    ...(Array.isArray(meta?.warnings) ? meta.warnings : [])
      .filter(
        (warning) => !warning?.point_id || String(warning.point_id) === String(point.point_id),
      )
      .map((warning) => ({ warning, scoped: false })),
  ];
  entries.forEach(({ warning, scoped }) => {
    const original = typeof warning === "string" ? { message: warning } : warning;
    const normalized = { ...original, point_id: point.point_id };
    warnings.push(normalized);
    const issues = Array.isArray(original?.issues) ? original.issues : [];
    const issuePoint = original?.point_id ?? (scoped ? point.point_id : null);
    const remaining = [];
    issues.forEach((issue) => {
      if (typeof issue?.message !== "string" || !issue.message.trim()) {
        remaining.push(issue);
        return;
      }
      if (
        String(issuePoint) !== String(point.point_id) ||
        issue.employee_id == null ||
        !employees.has(String(issue.employee_id))
      ) {
        remaining.push(issue);
        return;
      }
      const key = String(issue.employee_id);
      const personal = employeeIssues.get(key) || [];
      const date = original?.date || null;
      if (!personal.some((item) => item.date === date && item.message === issue.message))
        personal.push({ date, message: issue.message });
      employeeIssues.set(key, personal);
    });
    if (!issues.length || remaining.length)
      commonWarnings.push({ ...normalized, ...(issues.length ? { issues: remaining } : {}) });
  });
  return { warnings, commonWarnings, employeeIssues };
}

function hasNoAdmittedParticipants(point, rows, contest) {
  const meta = contest.data?.meta;
  const nomination = contest.applied?.nomination;
  if (
    !["quality", "courier"].includes(nomination) ||
    contest.applied?.employee_id != null ||
    meta?.rules_confirmed !== true ||
    !["complete", "partial"].includes(point.data_status) ||
    !Number.isInteger(point.participants_count) ||
    point.participants_count < 1 ||
    rows.length !== point.participants_count ||
    new Set(rows.map((row) => String(row.employee_id))).size !== point.participants_count ||
    !rows.every(
      (row) =>
        row.eligibility === "ineligible" && ["complete", "partial"].includes(row.data_status),
    ) ||
    !Array.isArray(point.warnings) ||
    !Array.isArray(meta.warnings)
  )
    return false;
  const requiredSources = [
    "roster",
    "role_history",
    "users",
    "roles",
    ...(nomination === "quality" && meta.quality_remarks_included === false ? [] : ["remarks"]),
    `orders:${point.point_id}`,
    `order_bounds:${point.point_id}`,
    `errors:${point.point_id}`,
    `decisions:${point.point_id}`,
    `v2:${point.point_id}`,
  ];
  if (!requiredSources.every((source) => meta.source_status?.[source] === true)) return false;
  return (
    point.warnings.length === 0 &&
    !meta.warnings.some(
      (warning) => !warning?.point_id || String(warning.point_id) === String(point.point_id),
    )
  );
}

const ordersOf = Object.fromEntries(COURIER_TIME_RATINGS.map(({ average, orders }) => [average, orders]));

export default function ContestTab({ contest: source, onOrderOpen }) {
  const [courierRating, setCourierRating] = useState(null);
  const timeRatings =
    source?.applied?.nomination === "courier" && Array.isArray(source.data?.rows)
      ? COURIER_TIME_RATINGS.filter(({ id }) => source.data.rows.some((row) => row[id]))
      : [];
  const timeRating = timeRatings.find(({ id }) => id === courierRating) ?? null;
  const contest = timeRating ? courierTimeContest(source, timeRating) : source;
  const retainedEmployee = useRef(null);
  const [activePointId, setActivePointId] = useState(null);
  const [podium, setPodium] = useState(true);
  const [catalogOpen, setCatalogOpen] = useState(false);
  useEffect(() => {
    if (
      catalogOpen &&
      (!contest?.canLoadParticipants ||
        contest?.participants?.error ||
        contest?.participants?.validationError)
    ) {
      setCatalogOpen(false);
      contest?.closeParticipants?.();
    }
  }, [
    catalogOpen,
    contest?.canLoadParticipants,
    contest?.participants?.error,
    contest?.participants?.validationError,
    contest?.closeParticipants,
  ]);
  // Табы только по кафе, выбранным в верхнем фильтре; при одном кафе табов нет.
  const selectedPointIds = new Set(
    (Array.isArray(contest?.applied?.point_list) ? contest.applied.point_list : []).map((point) =>
      String(point?.id),
    ),
  );
  const availablePoints = (
    Array.isArray(contest?.data?.meta?.points) ? contest.data.meta.points : []
  ).filter((point) => !selectedPointIds.size || selectedPointIds.has(String(point.point_id)));
  useEffect(() => {
    if (!contest?.canView) {
      setActivePointId(null);
      return;
    }
    if (!contest.data) return;
    setActivePointId((id) =>
      availablePoints.some((point) => String(point.point_id) === id)
        ? id
        : availablePoints.length
          ? String(availablePoints[0].point_id)
          : null,
    );
  }, [contest?.canView, contest?.data]);
  if (!contest?.canView) retainedEmployee.current = null;
  if (!contest?.canView)
    return <JacoAlert severity="info">Нет доступа к конкурсу и персональной истории.</JacoAlert>;
  const { config, draft, applied, data, loading, error, participants, detail } = contest;
  const nominations = Array.isArray(config?.nominations) ? config.nominations : [];
  const nomination = applied?.nomination || draft.nomination;
  const selectedNomination = draft.nomination || nomination;
  const resultTitle = nominations.find((item) => item.id === nomination)?.name;
  const showingResult = data && !error && !loading;
  const inlineEmployeeFocus = nomination === "manager_speed" || nomination === "courier";
  const isPolishedRating =
    nomination === "kitchen_load" ||
    nomination === "quality" ||
    nomination === "manager_speed" ||
    nomination === "courier";
  const qualityRemarksIncluded = data?.meta?.quality_remarks_included !== false;
  const participation = data?.meta?.participation;
  const monthly = participation?.mode === "monthly";
  const monthlyWithRole = monthly && (nomination === "kitchen_load" || nomination === "quality");
  const showRole = isPolishedRating && nomination !== "courier";
  const showAdmission = nomination === "quality" || nomination === "courier";
  const rows = Array.isArray(data?.rows) ? data.rows : [];
  const metrics = getContestMetrics(nomination).filter(({ key, optional }) => {
    if (key === "confirmed_remarks") return qualityRemarksIncluded;
    // В старых версиях часы допуска на кухне брали из той же метрики за период.
    if (!monthly && key === "participation_seconds" && nomination === "kitchen_load" && applied?.date_start === CONTEST_PERIOD.date_start)
      return false;
    // Время в радиусе показываем только на его вкладке, иначе таблица не помещается по ширине.
    if (COURIER_TIME_RATINGS.some(({ id, average }) => average === key && id !== (timeRating?.id ?? "by_avg_time"))) return false;
    return !optional || rows.some((row) => row.metrics?.[key] !== undefined);
  });
  if (timeRating) metrics.sort((a, b) => (b.key === timeRating.average) - (a.key === timeRating.average));
  const displayMeta =
    nomination === "quality" && data?.meta
      ? { ...data.meta, warnings: qualityHumanWarnings(data.meta.warnings) }
      : data?.meta;
  const points = availablePoints;
  const activePoint = points.find((point) => String(point.point_id) === activePointId) || points[0];
  const employeeContext =
    participants.contextKey || JSON.stringify([contestBaseKey(applied), draft.nomination]);
  if (
    retainedEmployee.current?.context !== employeeContext ||
    draft.employee_id == null ||
    String(retainedEmployee.current?.option.id) !== String(draft.employee_id)
  )
    retainedEmployee.current = null;
  const knownEmployee = rows.find((row) => String(row.employee_id) === String(draft.employee_id));
  const knownOption = participants.options.find(
    (item) => String(item.id) === String(draft.employee_id),
  );
  const knownName =
    contestEmployeeName(knownOption?.name, "") ||
    contestEmployeeName(knownEmployee?.employee_name, "");
  if (draft.employee_id != null && knownName)
    retainedEmployee.current = {
      context: employeeContext,
      option: { id: draft.employee_id, name: knownName, label: knownOption?.label || knownName },
    };
  const selectedEmployee =
    draft.employee_id == null
      ? null
      : retainedEmployee.current?.option || {
          id: draft.employee_id,
          name: "Выбранный сотрудник",
          label: "Выбранный сотрудник",
        };
  const employeeOptions =
    selectedEmployee &&
    !participants.options.some((item) => String(item.id) === String(selectedEmployee.id))
      ? [selectedEmployee, ...participants.options]
      : participants.options;
  const participantError = participants.error;

  const sortCell = (key, label, align = "left") => {
    if (monthly && key === "participation_seconds") label = "По графику с 01.09";
    const isKitchen = nomination === "kitchen_load";
    const help = isKitchen
      ? KITCHEN_METRIC_HELP[key]
      : nomination === "quality"
        ? QUALITY_METRIC_HELP[key]
        : nomination === "manager_speed"
          ? MANAGER_METRIC_HELP[key]
          : null;
    const wrapMetric =
      (nomination === "manager_speed" && Boolean(help)) ||
      ((monthlyWithRole || nomination === "courier") && metrics.some((metric) => metric.key === key));
    const cellAlign = isPolishedRating ? "left" : align;
    const sortControl = (
      <TableSortLabel
        active={contest.sortBy === key}
        direction={contest.sortBy === key ? contest.sortDir : "asc"}
        hideSortIcon={isPolishedRating}
        sx={
          isPolishedRating
            ? {
                position: "relative",
                whiteSpace: wrapMetric ? "normal" : "nowrap",
                flexShrink: wrapMetric ? 1 : 0,
                ...(wrapMetric ? { minWidth: 0 } : {}),
                "& .MuiTableSortLabel-icon": {
                  position: "absolute",
                  left: -18,
                  top: "calc(50% - 8px)",
                  m: 0,
                  fontSize: 16,
                },
              }
            : undefined
        }
        onClick={() =>
          contest.changeSort(
            key,
            contest.sortBy === key && contest.sortDir === "asc" ? "desc" : "asc",
          )
        }
      >
        {label}
      </TableSortLabel>
    );
    return (
      <TableCell
        key={key}
        align={cellAlign}
        sortDirection={contest.sortBy === key ? contest.sortDir : false}
      >
        {help ? (
          <Stack
            direction="row"
            spacing={0}
            sx={{
              alignItems: "center",
              justifyContent: cellAlign === "right" ? "flex-end" : "flex-start",
              ...(wrapMetric ? { minWidth: 0 } : {}),
            }}
          >
            {sortControl}
            <MetricLabel
              text={label}
              tooltipText={help}
              sx={{ display: "none" }}
            />
          </Stack>
        ) : (
          sortControl
        )}
      </TableCell>
    );
  };

  return (
    <Stack
      className={styles.screen}
      spacing={podium ? CP_SPACE.component : CP_SPACE.group}
      sx={{ pb: CP_SPACE.section }}
    >
      <div className={styles.controls}>
        <ContestNavigation
          nominations={nominations}
          value={selectedNomination}
          onChange={contest.changeNomination}
        />
        <div className={styles.employee}>
          <JacoAutocomplete
            size="small"
            label="Сотрудник"
            options={participantError ? [] : employeeOptions}
            value={selectedEmployee}
            disabled={!contest.canLoadParticipants}
            open={Boolean(
              catalogOpen &&
              contest.canLoadParticipants &&
              !participantError &&
              !participants.validationError &&
              (participants.loading || participants.loaded),
            )}
            onOpen={() => {
              if (contest.canLoadParticipants) {
                setCatalogOpen(true);
                contest.loadParticipants();
              }
            }}
            onClose={() => {
              setCatalogOpen(false);
              contest.closeParticipants();
            }}
            loading={participants.loading}
            loadingText="Загрузка сотрудников…"
            noOptionsText="Сотрудники не найдены"
            getOptionLabel={(item) => item?.label || item?.name || ""}
            getOptionKey={(item) => item.id}
            isOptionEqualToValue={(option, value) => String(option.id) === String(value.id)}
            onChange={(_, value) => contest.changeEmployee(value?.id ?? null)}
          />
        </div>
      </div>
      {contest.versions ? (
        <ContestVersions
          key={`${contest.versions.key}:${applied?.version_id ?? "live"}`}
          contest={contest}
        />
      ) : applied?.version_id != null ? (
        <Typography variant="body2">Показана сохранённая версия №{data?.meta?.version?.version ?? "—"}.</Typography>
      ) : !contest.dirty && applied?.point_list?.length > 1 ? (
        <Typography variant="body2" color="text.secondary">
          Чтобы открыть версии итогов за выбранный период, выберите одно кафе и нажмите «Показать».
        </Typography>
      ) : null}
      {participants.error ? (
        <Stack spacing={1}>
          <JacoAlert severity="error">{participants.error}</JacoAlert>
          <JacoButton
            tone="secondary"
            onClick={contest.loadParticipants}
            sx={{ alignSelf: "flex-start" }}
          >
            Повторить список сотрудников
          </JacoButton>
        </Stack>
      ) : null}
      <ContestMeta
        meta={displayMeta}
        period={applied}
        dirty={contest.dirty}
        hideWarnings={nomination === "kitchen_load" || points.length > 0}
        previousTitle={showingResult && selectedNomination !== nomination ? resultTitle : undefined}
        title={
          nominations.find((item) => item.id === selectedNomination)?.name ||
          resultTitle ||
          "Результаты конкурса"
        }
        podium={podium}
        pointName={showingResult && activePoint?.point_name}
        tools={
          <ContestToolbar
            podium={podium}
            onViewChange={setPodium}
            nomination={selectedNomination}
            participation={showingResult && selectedNomination === nomination ? participation : undefined}
            qualityRemarksIncluded={
              showingResult && selectedNomination === nomination
                ? data.meta?.quality_remarks_included
                : undefined
            }
            period={applied}
            point={showingResult ? activePoint : null}
            calculatedAt={displayMeta?.calculated_at}
          />
        }
      />
      {loading ? (
        <Stack
          direction="row"
          spacing={1.5}
          role="status"
          sx={{ alignItems: "center" }}
        >
          <CircularProgress size={22} />
          <Typography>Загрузка рейтинга…</Typography>
        </Stack>
      ) : null}
      {error ? (
        <Stack spacing={1}>
          <JacoAlert severity="error">{error}</JacoAlert>
          <JacoButton
            tone="secondary"
            onClick={contest.retry}
            sx={{ alignSelf: "flex-start" }}
          >
            Повторить загрузку
          </JacoButton>
        </Stack>
      ) : null}
      {showingResult ? (
        <>
          {timeRatings.length ? (
            <Box sx={{ display: "flex" }}>
              <ContestSwitcher
                label="Рейтинг курьеров"
                options={[
                  { value: null, label: "По доставкам" },
                  ...timeRatings.map(({ id, label }) => ({ value: id, label })),
                ]}
                value={timeRating?.id ?? null}
                onChange={(value) => {
                  if (value === (timeRating?.id ?? null)) return;
                  setCourierRating(value);
                  contest.changeSort("rank", "asc");
                }}
              />
            </Box>
          ) : null}
          {points.length > 1 ? (
            <Tabs
              value={String(activePoint.point_id)}
              onChange={(_, id) => setActivePointId(id)}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              aria-label="Кафе конкурса"
            >
              {points.map((point) => (
                <Tab
                  key={point.point_id}
                  value={String(point.point_id)}
                  label={point.point_name}
                />
              ))}
            </Tabs>
          ) : null}
          {(activePoint ? [activePoint] : []).map((point) => {
            const pointRows = rows.filter((row) => String(row.point_id) === String(point.point_id));
            const calculatedPeriod = isPolishedRating
              ? contestCalculatedPeriod(point, applied)
              : null;
            const { warnings, commonWarnings, employeeIssues } = pointDiagnostics(
              data.meta,
              point,
              pointRows,
            );
            const reasons = contestCalculationItems(
              data.meta,
              point,
              nomination === "kitchen_load"
                ? kitchenCommonWarnings(warnings)
                : nomination === "quality"
                  ? qualityHumanWarnings(commonWarnings)
                  : nomination === "courier"
                    ? [
                        ...commonWarnings,
                        ...warnings
                          .filter(isCourierCoverageWarning)
                          .map((warning) => ({ ...warning, issues: [] })),
                      ]
                    : commonWarnings,
              { displayedPeriod: calculatedPeriod },
            );
            const openMonth = contestParticipationMonths(pointRows[0]?.metrics?.participation_months)
              .find(({ status }) => status === "open");
            if (openMonth)
              reasons.push({
                code: "participation_open",
                dates: [],
                message: `${openMonth.label} учтён частично. Порог часов за этот месяц пока не влияет на допуск.`,
              });
            if (!podium && nomination === "quality")
              reasons.push({
                dates: [],
                message: `Дополнительное правило, которого нет в ТЗ. Среди сотрудников с подтверждённым нулём ошибок${qualityRemarksIncluded ? " и замечаний" : ""} выше место у того, кто отработал больше дней за рассчитанный период. При равном числе дней место общее.`,
              });
            const noAdmitted = hasNoAdmittedParticipants(point, pointRows, contest);
            const hasRankedParticipants =
              point.ranked_count === undefined
                ? pointRows.some((row) => row.rank != null)
                : Number.isInteger(point.ranked_count) && point.ranked_count > 0;
            const status =
              isPolishedRating &&
              point.data_status !== "error" &&
              point.is_preliminary &&
              hasRankedParticipants
                ? { value: "pending", label: "Предварительный рейтинг" }
                : contestResultStatus(
                    point.data_status,
                    point.is_preliminary ||
                      data.meta?.rules_confirmed === false ||
                      warnings.some((warning) => warning?.code === "rules_provisional"),
                  );
            const admissionMessage = (
              <>
                {noAdmitted && nomination === "quality" ? (
                  <Typography variant="body2">
                    {pointRows.some((row) => contestHoursShortfall(row.reason, row.metrics?.participation_months))
                      ? "Нет допущенных участников."
                      : qualityRemarksIncluded
                        ? "Нет участников без подтверждённых ошибок и замечаний."
                        : "Нет участников без подтверждённых ошибок."}
                  </Typography>
                ) : null}
                {noAdmitted && nomination === "courier" ? (
                  <Typography variant="body2">Нет допущенных участников.</Typography>
                ) : null}
              </>
            );
            const emptyMessage = !pointRows.length ? (
              <Typography color="text.secondary">
                {applied?.employee_id != null && point.participants_count > 0
                  ? "Выбранный сотрудник не найден в этом кафе за указанный период."
                  : point.data_status === "complete" && point.participants_count === 0
                    ? "За выбранный период в этом кафе нет участников номинации."
                    : "Данных об участниках недостаточно. Требуется проверка."}
              </Typography>
            ) : null;
            if (podium)
              return (
                <Box component="section" aria-label={`Рейтинг: ${point.point_name}`} key={point.point_id}>
                  <ContestPodium
                    key={nomination}
                    nomination={nomination}
                    timeRating={timeRating}
                    rows={pointRows}
                    status={status}
                    reasons={reasons}
                    warnings={warnings}
                    employeeIssues={employeeIssues}
                    includeRemarks={qualityRemarksIncluded}
                    minHours={participation?.min_hours}
                    onOpen={contest.openDetails}
                    disabled={contest.dirty}
                    period={applied}
                    calculatedPeriod={calculatedPeriod}
                    calculatedAt={displayMeta?.calculated_at}
                  >
                    {admissionMessage}
                    {emptyMessage}
                  </ContestPodium>
                </Box>
              );
            return (
              <Box
                component="section"
                aria-label={`Рейтинг: ${point.point_name}`}
                key={point.point_id}
                sx={{ minWidth: 0 }}
              >
                <SectionCard
                  title={point.point_name}
                  subtitle={
                    calculatedPeriod
                      ? `Рассчитанный период: ${contestPeriodLabel(calculatedPeriod)}`
                      : undefined
                  }
                  action={<ContestStatus {...status} />}
                >
                  <Stack spacing={CP_SPACE.related}>
                    <ContestReasonList items={reasons} />
                    {admissionMessage}
                    {pointRows.length ? (
                      <TableContainer
                        sx={
                          monthlyWithRole || nomination === "courier" ? { minWidth: 0, maxWidth: "100%" } : undefined
                        }
                      >
                        <Table
                          size="small"
                          aria-label={`Участники: ${point.point_name}`}
                          sx={{
                            minWidth: 780,
                            ...(monthlyWithRole && {
                              "& th, & td:not(:nth-of-type(2))": { px: 1.25 },
                              "& th:first-of-type, & td:first-of-type": { pl: 2.5 },
                            }),
                          }}
                        >
                          <TableHead>
                            <TableRow>
                              {sortCell("rank", "Место", "right")}
                              {sortCell("employee_name", "Сотрудник")}
                              {showRole ? <TableCell>Роль</TableCell> : null}
                              {metrics.map((metric) => sortCell(metric.key, metric.label, "right"))}
                              <TableCell>
                                {showAdmission ? "Допуск и причина" : "Состояние"}
                              </TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {pointRows.map((row) => {
                              const personalIssues =
                                employeeIssues.get(String(row.employee_id)) || [];
                              let reason = "";
                              if (nomination !== "kitchen_load") {
                                reason = contestIndividualReason(
                                  row.reason,
                                  warnings,
                                  point.data_status !== "complete",
                                );
                                personalIssues.forEach((issue) => {
                                  reason = reason.replaceAll(issue.message, "");
                                });
                                reason = reason.trim();
                                if (nomination === "manager_speed") reason = managerReason(reason);
                              }
                              const qualityDisplayReason =
                                nomination === "quality"
                                  ? qualityReason(reason, {
                                      ...row,
                                      warnings: commonWarnings,
                                      concise: true,
                                      remarksIncluded: qualityRemarksIncluded,
                                    })
                                  : "";
                              const qualityDisplayIssues =
                                nomination === "quality"
                                  ? qualityPersonalIssues(personalIssues, commonWarnings, {
                                      concise: true,
                                    })
                                  : [];
                              const courierDisplayReason =
                                nomination === "courier"
                                  ? row.eligibility === "pending"
                                    ? courierPendingReason(row, warnings, personalIssues)
                                    : courierReason(reason, row)
                                  : "";
                              const courierDisplayIssues =
                                nomination === "courier"
                                  ? courierPersonalIssues(personalIssues, row, courierDisplayReason)
                                  : [];
                              const sharedState =
                                row.data_status === point.data_status ||
                                (["partial", "pending"].includes(row.data_status) &&
                                  ["partial", "pending"].includes(point.data_status));
                              const showRowState =
                                !sharedState &&
                                !(
                                  showAdmission &&
                                  row.eligibility === "pending" &&
                                  row.data_status === "pending"
                                );
                              return (
                                <TableRow
                                  hover
                                  key={`${row.point_id}-${row.employee_id}`}
                                  sx={{
                                    "&&:hover > .MuiTableCell-root, &&:has(button:focus-visible) > .MuiTableCell-root":
                                      { bgcolor: uiTableColors.nameHover },
                                  }}
                                >
                                  <TableCell align={isPolishedRating ? "left" : "right"}>
                                    {formatContestNumber(row.rank, 0)}
                                  </TableCell>
                                  <TableCell sx={{ p: 0, position: "relative", cursor: contest.dirty ? "default" : "pointer" }}>
                                    <JacoButton
                                      compact
                                      disabled={contest.dirty}
                                      disableRipple
                                      tone="secondary"
                                      variant="text"
                                      aria-label={`Подробнее: ${contestEmployeeName(row.employee_name)}, ${row.point_name}`}
                                      sx={{
                                        typography: "subtitle2",
                                        "&&": {
                                          fontWeight: 700,
                                          fontSize: isPolishedRating ? 16 : undefined,
                                        },
                                        position: "static",
                                        display: "flex",
                                        width: "100%",
                                        justifyContent: "flex-start",
                                        textAlign: "left",
                                        whiteSpace: "nowrap",
                                        bgcolor: "transparent",
                                        color: "primary.main",
                                        cursor: "pointer",
                                        WebkitTapHighlightColor: "transparent",
                                        textDecoration: "none",
                                        borderRadius: 0,
                                        minHeight: "auto",
                                        minWidth: 0,
                                        px: monthlyWithRole ? 1.25 : 2,
                                        py: 0.75,
                                        "&::after": {
                                          content: '\"\"',
                                          position: "absolute",
                                          inset: 0,
                                          cursor: "pointer",
                                        },
                                        "&:hover": {
                                          bgcolor: "transparent",
                                          color: "primary.dark",
                                          textDecoration: "none",
                                        },
                                        "&:active, &:focus": {
                                          bgcolor: "transparent",
                                          textDecoration: "none",
                                        },
                                        "&:focus-visible": {
                                          bgcolor: "transparent",
                                          outline: inlineEmployeeFocus ? "none" : "2px solid",
                                          outlineColor: "primary.main",
                                          outlineOffset: 2,
                                        },
                                        ...(inlineEmployeeFocus
                                          ? {
                                              "&:focus-visible > .contest-employee-name": {
                                                outline: "2px solid",
                                                outlineColor: "primary.main",
                                                outlineOffset: 2,
                                              },
                                            }
                                          : {}),
                                      }}
                                      onClick={() => contest.openDetails(row)}
                                    >
                                      {inlineEmployeeFocus ? (
                                        <Box
                                          component="span"
                                          className="contest-employee-name"
                                          sx={{ fontSize: "inherit !important" }}
                                        >
                                          {contestEmployeeName(row.employee_name)}
                                        </Box>
                                      ) : (
                                        contestEmployeeName(row.employee_name)
                                      )}
                                    </JacoButton>
                                  </TableCell>
                                  {showRole ? (
                                    <TableCell
                                      sx={
                                        nomination === "manager_speed"
                                          ? { fontSize: 16 }
                                          : undefined
                                      }
                                    >
                                      {row.role || "—"}
                                    </TableCell>
                                  ) : null}
                                  {metrics.map((metric) => (
                                    <TableCell
                                      key={metric.key}
                                      align={isPolishedRating ? "left" : "right"}
                                      sx={monthlyWithRole || metric.optional ? { whiteSpace: "nowrap" } : undefined}
                                    >
                                      <ContestMetric
                                        value={row.metrics?.[metric.key]}
                                        format={metric.format}
                                        metricKey={metric.key}
                                      />
                                      {row.metrics?.[ordersOf[metric.key]] > 0 && (
                                        <Typography component="div" color="text.secondary" variant="caption">
                                          Доставок — {formatContestNumber(row.metrics[ordersOf[metric.key]], 0)}
                                        </Typography>
                                      )}
                                      {metric.key === "measured_orders" && row.metrics?.no_kitchen_orders > 0 && (
                                        <Typography component="div" color="text.secondary" variant="caption">
                                          Без приготовления — {formatContestNumber(row.metrics.no_kitchen_orders, 0)}
                                        </Typography>
                                      )}
                                    </TableCell>
                                  ))}
                                  <TableCell
                                    sx={{
                                      width:
                                        nomination === "manager_speed"
                                          ? 220
                                          : nomination === "courier"
                                            ? { xs: 260, md: "28%" }
                                            : monthlyWithRole ? "24%" : 360,
                                      maxWidth: nomination === "courier" ? 400 : 360,
                                      ...(nomination === "manager_speed"
                                        ? { minWidth: 200 }
                                        : nomination === "courier"
                                          ? { minWidth: 260 }
                                          : monthlyWithRole ? { minWidth: 230 } : {}),
                                      whiteSpace: "normal",
                                      overflowWrap: "anywhere",
                                    }}
                                  >
                                    <Stack spacing={0.5}>
                                      {nomination === "kitchen_load" ? (
                                        <Typography
                                          component="div"
                                          sx={{
                                            ...uiTypography.label,
                                            fontSize: 16,
                                            lineHeight: 1.5,
                                          }}
                                        >
                                          {kitchenRowReason(row, personalIssues)}
                                        </Typography>
                                      ) : nomination === "quality" ? (
                                        <Stack
                                          spacing={0.5}
                                          sx={{
                                            "& .MuiTypography-root": {
                                              fontSize: 16,
                                              lineHeight: 1.5,
                                            },
                                          }}
                                        >
                                          {!qualityDisplayReason && !qualityDisplayIssues.length ? (
                                            <Typography component="div">
                                              {qualityAdmissionLabel(row.eligibility)}
                                            </Typography>
                                          ) : null}
                                          {qualityDisplayReason ? (
                                            <Typography component="div">
                                              {qualityDisplayReason}
                                            </Typography>
                                          ) : null}
                                          <ContestEmployeeIssues issues={qualityDisplayIssues} />
                                        </Stack>
                                      ) : nomination === "manager_speed" ? (
                                        <Stack
                                          spacing={0.5}
                                          sx={{
                                            "& .MuiTypography-root": {
                                              fontSize: 16,
                                              fontWeight: 400,
                                              lineHeight: 1.5,
                                            },
                                          }}
                                        >
                                          {reason ? (
                                            <Typography component="div">{reason}</Typography>
                                          ) : null}
                                          <ContestEmployeeIssues
                                            issues={personalIssues.map((issue) => ({
                                              ...issue,
                                              message: managerReason(issue.message),
                                            }))}
                                          />
                                          {!reason && !personalIssues.length ? (
                                            <Typography component="div">
                                              {row.eligibility === "ineligible"
                                                ? "Не допущен"
                                                : row.rank == null
                                                  ? "Место не рассчитано"
                                                  : showRowState
                                                    ? contestResultStatus(row.data_status).label
                                                    : "—"}
                                            </Typography>
                                          ) : null}
                                        </Stack>
                                      ) : nomination === "courier" ? (
                                        <Stack
                                          spacing={0.5}
                                          sx={{
                                            "& .MuiTypography-root": {
                                              fontSize: 16,
                                              lineHeight: 1.5,
                                            },
                                          }}
                                        >
                                          {!courierDisplayReason && !courierDisplayIssues.length ? (
                                            <Typography component="div">
                                              {qualityAdmissionLabel(row.eligibility)}
                                            </Typography>
                                          ) : null}
                                          {courierDisplayReason &&
                                          courierDisplayReason !==
                                            qualityAdmissionLabel(row.eligibility) ? (
                                            <Typography component="div">
                                              {courierDisplayReason}
                                            </Typography>
                                          ) : null}
                                          <ContestEmployeeIssues issues={courierDisplayIssues} />
                                          {row.rank == null &&
                                          row.eligibility === "eligible" &&
                                          !courierDisplayReason &&
                                          !courierDisplayIssues.length ? (
                                            <Typography component="div">
                                              Место не рассчитано
                                            </Typography>
                                          ) : null}
                                        </Stack>
                                      ) : (
                                        <>
                                          {showAdmission && row.eligibility !== "pending" ? (
                                            <ContestStatus
                                              value={row.eligibility}
                                              eligibility
                                            />
                                          ) : null}
                                          {!showAdmission && row.eligibility === "ineligible" ? (
                                            <Typography variant="body2">Не допущен</Typography>
                                          ) : null}
                                          {row.rank == null &&
                                          row.eligibility !== "ineligible" &&
                                          !reason &&
                                          !personalIssues.length ? (
                                            <Typography variant="body2">
                                              Место не рассчитано
                                            </Typography>
                                          ) : showRowState && !reason && !personalIssues.length ? (
                                            <ContestStatus value={row.data_status} />
                                          ) : null}
                                          {reason ? (
                                            <Typography
                                              component="div"
                                              sx={{ ...uiTypography.label, lineHeight: 1.5 }}
                                            >
                                              {reason}
                                            </Typography>
                                          ) : null}
                                          <ContestEmployeeIssues issues={personalIssues} />
                                          {!showAdmission &&
                                          row.rank != null &&
                                          row.eligibility !== "ineligible" &&
                                          !reason &&
                                          !personalIssues.length &&
                                          sharedState
                                            ? "—"
                                            : null}
                                        </>
                                      )}
                                    </Stack>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    ) : (
                      emptyMessage
                    )}
                  </Stack>
                </SectionCard>
              </Box>
            );
          })}
          {!rows.length && points.length === 0 ? (
            <Typography color="text.secondary">
              {data.meta?.is_preliminary === false &&
              !Object.values(data.meta?.source_status || {}).some(
                (available) => available === false,
              )
                ? "За выбранный период участников не найдено."
                : "Данных об участниках недостаточно. Требуется проверка."}
            </Typography>
          ) : null}
        </>
      ) : null}
      {!loading && !error && !data ? (
        <Typography color="text.secondary">Выберите фильтры и нажмите «Показать».</Typography>
      ) : null}
      {detail.open ? (
        <ContestDetailsModal
          podium={podium}
          timeRating={timeRating}
          contest={contest}
          onOrderOpen={onOrderOpen}
        />
      ) : null}
    </Stack>
  );
}
