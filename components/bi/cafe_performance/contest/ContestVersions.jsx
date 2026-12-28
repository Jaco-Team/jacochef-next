"use client";

import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { JacoAlert, JacoButton, JacoModal, JacoSelect, JacoSurface, JacoTextInput } from "@/design-system/shared/ui";
import { CP_SPACE } from "../layout";
import { contestDateTime, contestPeriodLabel } from "./ContestMeta";
import { CONTEST_NOMINATIONS, contestVacationHoursPerDay, formatContestDuration, formatContestNumber, getContestMetrics, isFinalContestPeriod } from "./model";

const changeNames = {
  rank: "Место",
  eligibility: "Допуск",
  data_status: "Полнота данных",
  reason: "Основание",
  role: "Роль",
  participant: "Участие",
  participation_months: "Часы по графику по месяцам",
  basis: "Основания расчёта",
  by_avg_time_rank: "Место по среднему времени",
  by_avg_time_eligibility: "Допуск по среднему времени",
  by_avg_time_reason: "Основание по среднему времени",
  timed_orders: "Доставок с измеренным временем",
  by_time_rank: "Место по времени в радиусе",
  by_time_eligibility: "Допуск по времени в радиусе",
  by_time_reason: "Основание по времени в радиусе",
  radius_orders: "Доставок в радиусе",
  trainee_days: "Дней стажёром",
  no_kitchen_orders: "Без приготовления",
  handoff_measured_orders: "Заказов в среднем времени отдачи",
  handoff_measured_days: "Дней в среднем времени отдачи",
  handoff_daily_avg_seconds: "Средняя отдача по дням",
  handoff_order_avg_seconds: "Средняя отдача по заказам",
};
const valueNames = {
  eligible: "Допущен",
  ineligible: "Не допущен",
  pending: "Требует проверки",
  complete: "Полные данные",
  partial: "Не все данные",
  unavailable: "Нет данных",
};

function versionName(item) {
  const status = item.is_current === true
    ? "действующая"
    : item.status === "approved" ? "утверждена" : "черновик";
  return `Версия №${item.version} · ${status}`;
}

function changeValue(value, metric, field) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Да" : "Нет";
  if (metric?.format === "duration" || field.endsWith("_seconds"))
    return formatContestDuration(value);
  if (typeof value === "number") return formatContestNumber(value);
  if (typeof value !== "string") return "—";
  return Object.hasOwn(valueNames, value) ? valueNames[value] : value;
}

function VersionInfo({ version, nomination, period, participation }) {
  const metrics = getContestMetrics(nomination);
  return (
    <Stack spacing={CP_SPACE.related} sx={{ overflowWrap: "anywhere" }}>
      <Typography variant="body2">
        {versionName(version)}. Период {period}. Данные на {contestDateTime(version.cutoff_at)} по Самаре. Правила {version.rules_version}.
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Создана {contestDateTime(version.created_at)} сотрудником №{version.created_by}.
        {version.status === "approved"
          ? ` Утверждена ${contestDateTime(version.approved_at)} сотрудником №${version.approved_by}.`
          : " Итоги предварительные."}
      </Typography>
      {version.reason && <Typography variant="body2">Причина выпуска — {version.reason}</Typography>}
      {version.previous_version > 0 ? (
        <Box component="details">
          <Typography component="summary" variant="body2" sx={{ cursor: "pointer" }}>
            Изменения с версии №{version.previous_version} ({version.changes.length})
          </Typography>
          <Stack spacing={CP_SPACE.related} sx={{ pt: CP_SPACE.related }}>
            {version.changes.length === 0 && (
              <Typography variant="body2">Изменений нет.</Typography>
            )}
            {version.changes.map(({ employee_name, employee_id, field, before, after }, index) => {
              const metric = metrics.find((item) => item.key === field);
              const label = field === "participation_months" && contestVacationHoursPerDay(participation)
                ? "Часы для допуска по месяцам"
                : metric?.label ?? changeNames[field] ?? field;
              return (
                <Box key={index}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {employee_name || `Сотрудник №${employee_id}`}
                  </Typography>
                  <Typography variant="body2">
                    {field === "basis"
                      ? "Изменились основания расчёта, итоговые показатели прежние."
                      : `${label} · ${changeValue(before, metric, field)} → ${changeValue(after, metric, field)}`}
                  </Typography>
                </Box>
              );
            })}
          </Stack>
        </Box>
      ) : (
        <Typography variant="body2">Первая версия, сравнение пока недоступно.</Typography>
      )}
    </Stack>
  );
}

export default function ContestVersions({ contest }) {
  const { applied, data, versions, loading } = contest;
  const [action, setAction] = useState(null);
  const [reason, setReason] = useState("");
  const { selected, items, canApprove, canCreate } = versions;
  const archived = applied.version_id != null;
  const approving = action === "approve";
  const repeat = items.length > 0;
  const period = contestPeriodLabel(applied);
  const valid = approving ? canApprove : canCreate && (!repeat || !!reason.trim()) && reason.length <= 500;
  const options = [
    { id: "live", name: "Текущий расчёт" },
    ...items.map((item) => ({ id: item.id, name: versionName(item) })),
  ];
  if (archived && !selected)
    options.push({ id: applied.version_id, name: "Сохранённая версия" });
  const nomination = CONTEST_NOMINATIONS.find((entry) => entry.id === applied.nomination)?.name;
  const ready = !contest.dirty && !loading && !!data && !contest.error && !versions.loading;
  if (!archived && !repeat && !versions.error && !canCreate && !versions.loading) return null;
  const close = () => {
    setAction(null);
    setReason("");
  };
  return (
    <JacoSurface
      component="section"
      aria-label="Версии итогов"
      sx={{ p: CP_SPACE.component }}
    >
      <Stack spacing={CP_SPACE.related}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={CP_SPACE.related}
          sx={{ alignItems: { md: "center" } }}
        >
          {repeat || archived ? (
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <JacoSelect
                label="Версия итогов"
                allowNone={false}
                value={applied.version_id ?? "live"}
                options={options}
                disabled={versions.loading}
                onChange={(event) => versions.select(event.target.value)}
              />
            </Box>
          ) : (
            <Typography variant="body2" sx={{ flex: 1 }}>Текущий расчёт · {period}</Typography>
          )}
          {(repeat || archived || versions.error) && (
            <JacoButton tone="secondary" disabled={versions.loading} onClick={versions.reload}>
              Обновить список
            </JacoButton>
          )}
          {canCreate && (
            <JacoButton disabled={!ready} onClick={() => setAction("create")}>
              Сохранить итоги
            </JacoButton>
          )}
          {canApprove && (
            <JacoButton disabled={!ready} onClick={() => setAction("approve")}>
              Утвердить версию
            </JacoButton>
          )}
        </Stack>
        {versions.loading && <Typography role="status">Обновляем версии…</Typography>}
        {versions.error && <JacoAlert severity="error">{versions.error}</JacoAlert>}
        {selected && <VersionInfo version={selected} nomination={applied.nomination} period={period} participation={data?.meta?.participation} />}
        {archived && !selected && !versions.loading && !versions.error && (
          <JacoAlert severity="warning">Выбранной версии нет в списке. Обновите список версий.</JacoAlert>
        )}
      </Stack>
      {action && (
        <JacoModal
          open
          title={approving ? `Утвердить версию №${selected?.version}?` : "Сохранить итоги?"}
          maxWidth="sm"
          onClose={close}
          actions={
            <>
              <JacoButton tone="secondary" onClick={close}>Отмена</JacoButton>
              <JacoButton
                disabled={!valid || !ready}
                onClick={() => {
                  versions.save(action, reason);
                  close();
                }}
              >
                {approving ? "Утвердить" : "Сохранить"}
              </JacoButton>
            </>
          }
        >
          <Stack spacing={CP_SPACE.component}>
            <Typography>
              {applied.point_list[0].name || `Кафе №${applied.point_list[0].id}`} · {nomination} · {period}
            </Typography>
            {approving ? (
              <Typography>
                Действующей станет версия с данными на {contestDateTime(selected?.cutoff_at)} по Самаре.
              </Typography>
            ) : (
              <>
                <Typography>
                  Сохраним итоги этой номинации по всем сотрудникам кафе на момент сохранения.
                  Изменения в исходных данных не повлияют на сохранённую версию.
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {isFinalContestPeriod(applied)
                    ? "Сначала создадим черновик. Для утверждения потребуется отдельное подтверждение."
                    : "Итоги останутся предварительными. Утвердить можно только версию за весь конкурс, созданную после его завершения."}
                </Typography>
                <JacoTextInput
                  label="Причина выпуска"
                  required={repeat}
                  multiline
                  minRows={2}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  slotProps={{ htmlInput: { maxLength: 500 } }}
                  helperText={repeat ? "Для повторного выпуска укажите причину. До 500 символов." : "До 500 символов."}
                />
              </>
            )}
          </Stack>
        </JacoModal>
      )}
    </JacoSurface>
  );
}
