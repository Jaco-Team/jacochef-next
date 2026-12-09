import { useCallback, useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import {
  Divider,
  Grid,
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
import {
  JacoAlert,
  JacoButton,
  JacoCheckboxField,
  JacoCompactTabs,
  JacoDatePicker,
  JacoSelect,
  JacoTextInput,
  useJacoConfirm,
} from "@/design-system/shared/ui";
import useApi from "@/src/hooks/useApi";
import StaffScheduleResponsiveModal from "./StaffScheduleResponsiveModal";

const emptyAbsence = () => ({ id: null, type: "", date_start: "", date_end: "", comment: "" });
const formatDate = (value) =>
  value && dayjs(value).isValid() ? dayjs(value).format("DD.MM.YYYY") : "—";

export function isAbsenceDraftComplete(absence, types = []) {
  const hasType = types.some((item) => String(item.id) === String(absence?.type));
  return Boolean(
    hasType &&
      absence?.date_start &&
      absence?.date_end &&
      absence.date_end >= absence.date_start,
  );
}

const noEmployeeAccess = { allowed: false, canDismiss: false };

// Вкладку «Персонал» показываем только тем, у кого есть доступ к модулю «Персонал».
// Увольнение дополнительно требует право графика «Увольнение сотрудника».
export function useEmployeeManagementAccess(open) {
  const { api_laravel: scheduleApi } = useApi("staff_schedule");
  const [access, setAccess] = useState(noEmployeeAccess);

  useEffect(() => {
    let active = true;
    setAccess(noEmployeeAccess);
    if (!open) return undefined;
    scheduleApi("get_employee_management_access")
      .then((response) => {
        if (!active) return;
        const allowed = response?.st === true && Boolean(response.employees_module_access);
        setAccess({ allowed, canDismiss: allowed && response.can_dismiss_employee === true });
      })
      .catch(() => {
        if (active) setAccess(noEmployeeAccess);
      });
    return () => {
      active = false;
    };
  }, [open, scheduleApi]);

  return access;
}

function AbsenceTable({ rows, canEdit, saving, onEdit, onDelete }) {
  if (!rows.length) {
    return <Typography color="text.secondary">Отсутствия не добавлены</Typography>;
  }

  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Тип</TableCell>
            <TableCell>С</TableCell>
            <TableCell>По</TableCell>
            <TableCell>Комментарий</TableCell>
            <TableCell>Создатель</TableCell>
            <TableCell>Дата создания</TableCell>
            {canEdit ? <TableCell /> : null}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((item, index) => (
            <TableRow key={item.id ?? index}>
              <TableCell>{item.absence_type ?? item.type_name ?? "—"}</TableCell>
              <TableCell>{formatDate(item.date_start)}</TableCell>
              <TableCell>{formatDate(item.date_end)}</TableCell>
              <TableCell>{item.comment || "—"}</TableCell>
              <TableCell>{item.user_name || "—"}</TableCell>
              <TableCell>{formatDate(item.date_create ?? item.created_at)}</TableCell>
              {canEdit ? (
                <TableCell align="right">
                  <Stack
                    direction="row"
                    spacing={0.5}
                    sx={{ justifyContent: "flex-end" }}
                  >
                    <Tooltip title="Редактировать">
                      <span>
                        <IconButton
                          size="small"
                          aria-label="Редактировать"
                          disabled={saving}
                          onClick={() => onEdit(item)}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title="Удалить">
                      <span>
                        <IconButton
                          size="small"
                          color="error"
                          aria-label="Удалить"
                          disabled={saving}
                          onClick={() => onDelete(item)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export default function StaffScheduleEmployeePanel({ userId, onChanged, canDismiss = false }) {
  const { api_laravel: employeeApi } = useApi("employees");
  const { api_laravel: scheduleApi } = useApi("staff_schedule");
  const { confirm, ConfirmDialog } = useJacoConfirm();
  const generation = useRef(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [section, setSection] = useState("work");
  const [official, setOfficial] = useState(false);
  const [officialDate, setOfficialDate] = useState(() => dayjs().format("YYYY-MM-DD"));
  const [absence, setAbsence] = useState(emptyAbsence);
  const [dismissalOpen, setDismissalOpen] = useState(false);
  const [dismissalDate, setDismissalDate] = useState(() => dayjs().format("YYYY-MM-DD"));
  const [dismissalReason, setDismissalReason] = useState("");

  const readEmployee = useCallback(async () => {
    const response = await employeeApi("get_employee_management", { user_id: userId });
    if (response?.st !== true || !response.user || Number(response.user.id) !== Number(userId)) {
      throw new Error(response?.text || "Не удалось загрузить данные сотрудника");
    }
    return response;
  }, [employeeApi, userId]);

  useEffect(() => {
    const current = ++generation.current;
    setData(null);
    setError("");
    setMessage("");
    setAbsence(emptyAbsence());
    setOfficialDate(dayjs().format("YYYY-MM-DD"));
    setDismissalOpen(false);
    setSaving(false);
    setLoading(false);
    if (!userId) return undefined;
    setLoading(true);
    readEmployee()
      .then((response) => {
        if (current !== generation.current) return;
        setData(response);
        setOfficial(Number(response.user.acc_to_kas) === 1);
        setSection(response.permissions?.work?.view ? "work" : "absence");
      })
      .catch((failure) => {
        if (current === generation.current)
          setError(
            failure?.response?.data?.text ||
              failure?.message ||
              "Не удалось загрузить данные сотрудника",
          );
      })
      .finally(() => {
        if (current === generation.current) setLoading(false);
      });
    return () => {
      generation.current += 1;
    };
  }, [userId, readEmployee]);

  const mutate = async (method, payload, successText) => {
    if (saving || loading) return false;
    const current = generation.current;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      // Увольнение идёт через маршрут графика: он проверяет право «Увольнение сотрудника».
      const request = method === "dismiss_employee" ? scheduleApi : employeeApi;
      const response = await request(method, { ...payload, user_id: userId });
      if (response?.st !== true)
        throw new Error(response?.text || "Не удалось сохранить изменения");
      if (current !== generation.current) return false;
      const isFutureEmploymentChange =
        method === "save_official_employment" &&
        payload.date_start_day > dayjs().format("YYYY-MM-DD");
      setMessage(
        isFutureEmploymentChange
          ? `${response.text || successText}. Дата применения: ${formatDate(payload.date_start_day)}.`
          : response.text || successText,
      );
      try {
        const [employeeResult, scheduleResult] = await Promise.allSettled([
          readEmployee(),
          Promise.resolve(onChanged?.()),
        ]);
        if (current !== generation.current) return false;
        if (employeeResult.status === "fulfilled") {
          setData(employeeResult.value);
          setOfficial(Number(employeeResult.value.user.acc_to_kas) === 1);
        } else {
          setData(null);
          throw employeeResult.reason;
        }
        if (scheduleResult.status === "rejected") throw scheduleResult.reason;
      } catch (failure) {
        if (current === generation.current)
          setError(failure?.message || "Изменения сохранены, но не удалось обновить данные");
      }
      return true;
    } catch (failure) {
      if (current === generation.current)
        setError(
          failure?.response?.data?.text || failure?.message || "Не удалось сохранить изменения",
        );
      return false;
    } finally {
      if (current === generation.current) setSaving(false);
    }
  };

  const types = Array.isArray(data?.absence_types) ? data.absence_types : [];
  const absences = Array.isArray(data?.absence_history) ? data.absence_history : [];
  const canViewWork = Boolean(data?.permissions?.work?.view);
  const canViewAbsences = Boolean(data?.permissions?.absences?.view);
  const canEditWork = Boolean(data?.permissions?.work?.edit);
  const canEditAbsences = Boolean(data?.permissions?.absences?.edit);
  const dismissed = Number(data?.user?.app_id) === 0;
  const absenceComplete = isAbsenceDraftComplete(absence, types);
  const validOfficialDate =
    /^\d{4}-\d{2}-\d{2}$/.test(officialDate) &&
    dayjs(officialDate).isValid() &&
    dayjs(officialDate).format("YYYY-MM-DD") === officialDate &&
    !dayjs(officialDate).isBefore(dayjs(), "day");
  const officialChanged = official !== (Number(data?.user?.acc_to_kas) === 1);
  const canDismissEmployee = canDismiss && canEditWork && !dismissed;
  const validDismissalDate =
    /^\d{4}-\d{2}-\d{2}$/.test(dismissalDate) &&
    dayjs(dismissalDate).isValid() &&
    !dayjs(dismissalDate).isBefore(dayjs(), "day");
  const dismissalComplete = validDismissalDate && Boolean(dismissalReason.trim());

  const openDismissal = () => {
    setDismissalDate(dayjs().format("YYYY-MM-DD"));
    setDismissalReason("");
    setDismissalOpen(true);
  };

  const dismissEmployee = async () => {
    if (!canDismissEmployee || !dismissalComplete) return;
    const ok = await mutate(
      "dismiss_employee",
      { date_start_day: dismissalDate, textDel: dismissalReason.trim() },
      "Увольнение сохранено",
    );
    if (ok) setDismissalOpen(false);
  };

  const saveOfficialEmployment = () => {
    if (!canEditWork || dismissed || !validOfficialDate || !officialChanged) return;
    return mutate(
      "save_official_employment",
      { acc_to_kas: official ? 1 : 0, date_start_day: officialDate },
      "Изменение трудоустройства сохранено",
    );
  };

  const saveAbsence = async () => {
    if (!canEditAbsences || !absenceComplete) return;
    const ok = await mutate(
      absence.id ? "save_absence" : "add_absence",
      {
        id: absence.id,
        type: Number(absence.type),
        date_start: absence.date_start,
        date_end: absence.date_end,
        comment: absence.comment,
      },
      "Отсутствие сохранено",
    );
    if (ok) setAbsence(emptyAbsence());
  };

  const deleteAbsence = async (item) => {
    const current = generation.current;
    if (
      !(await confirm({
        title: "Удалить отсутствие?",
        message: "Запись будет удалена из истории отсутствий сотрудника.",
        confirmLabel: "Удалить",
        cancelLabel: "Отмена",
        confirmTone: "danger",
        cancelTone: "danger",
      }))
    )
      return;
    if (current !== generation.current) return;
    const ok = await mutate("delete_absence", { id: item.id }, "Отсутствие удалено");
    if (ok && Number(absence.id) === Number(item.id)) setAbsence(emptyAbsence());
  };

  const sections = [
    ...(canViewWork ? [{ value: "work", label: "Работа" }] : []),
    ...(canViewAbsences
      ? [{ value: "absence", label: absences.length ? `Отсутствия (${absences.length})` : "Отсутствия" }]
      : []),
  ];

  return (
    <Stack spacing={2}>
      {loading ? <Typography role="status">Загрузка данных сотрудника…</Typography> : null}
      {error ? <JacoAlert severity="error">{error}</JacoAlert> : null}
      {message ? <JacoAlert severity="success">{message}</JacoAlert> : null}
      {data && !sections.length ? (
        <JacoAlert severity="info">Нет прав на трудоустройство и отсутствия сотрудника</JacoAlert>
      ) : null}

      {sections.length ? (
        <JacoCompactTabs
          items={sections}
          value={sections.some((item) => item.value === section) ? section : sections[0].value}
          onChange={(_, value) => setSection(value)}
        />
      ) : null}

      {canViewWork && section === "work" ? (
        <Grid
          container
          spacing={2}
          sx={{ pt: 1, alignItems: "center" }}
        >
          {dismissed ? (
            <Grid size={12}>
              <Typography>
                Уволен{data.user.date_del ? ` с ${formatDate(data.user.date_del)}` : ""}
              </Typography>
            </Grid>
          ) : null}
          <Grid size={{ xs: 12, sm: 6 }}>
            <JacoDatePicker
              label="Дата применения изменений"
              value={officialDate}
              minDate={dayjs()}
              disabled={!canEditWork || dismissed || saving}
              onChange={(value) =>
                setOfficialDate(value?.isValid() ? value.format("YYYY-MM-DD") : "")
              }
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <JacoCheckboxField
              label="Официальное трудоустройство"
              checked={official}
              disabled={!canEditWork || saving || dismissed}
              onChange={(event) => setOfficial(event.target.checked)}
            />
          </Grid>
          {canEditWork && !dismissed ? (
            <Grid size={12}>
              <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
                Сегодня — сразу, будущая дата — запланированное изменение
              </Typography>
            </Grid>
          ) : null}
          {canEditWork && !dismissed ? (
            <Grid size={12}>
              <JacoButton
                tone="success"
                disabled={saving || !validOfficialDate || !officialChanged}
                onClick={saveOfficialEmployment}
              >
                Применить изменения
              </JacoButton>
            </Grid>
          ) : null}
          {canDismissEmployee ? (
            <Grid size={12}>
              <Divider sx={{ mb: 2 }} />
              <JacoButton
                tone="danger"
                disabled={saving}
                onClick={openDismissal}
              >
                Уволить сотрудника
              </JacoButton>
            </Grid>
          ) : null}
        </Grid>
      ) : null}

      {canViewAbsences && section === "absence" ? (
        <Stack
          spacing={2}
          sx={{ pt: 1 }}
        >
          {canEditAbsences ? (
            <Grid
              container
              spacing={2}
              sx={{ alignItems: "center" }}
            >
              <Grid size={{ xs: 12, md: 3 }}>
                <JacoSelect
                  label="Тип"
                  options={types}
                  value={absence.type}
                  allowNone={false}
                  disabled={saving}
                  onChange={(event) =>
                    setAbsence((prev) => ({ ...prev, type: event.target.value }))
                  }
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <JacoDatePicker
                  label="С"
                  value={absence.date_start}
                  disabled={saving}
                  onChange={(value) =>
                    setAbsence((prev) => ({
                      ...prev,
                      date_start: value?.isValid() ? value.format("YYYY-MM-DD") : "",
                    }))
                  }
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <JacoDatePicker
                  label="По"
                  value={absence.date_end}
                  minDate={absence.date_start || undefined}
                  disabled={saving}
                  onChange={(value) =>
                    setAbsence((prev) => ({
                      ...prev,
                      date_end: value?.isValid() ? value.format("YYYY-MM-DD") : "",
                    }))
                  }
                />
              </Grid>
              <Grid size={{ xs: 12, md: 3 }}>
                <JacoTextInput
                  label="Комментарий"
                  value={absence.comment}
                  disabled={saving}
                  onChange={(event) =>
                    setAbsence((prev) => ({ ...prev, comment: event.target.value }))
                  }
                />
              </Grid>
              <Grid size={12}>
                <Stack
                  direction="row"
                  spacing={1}
                >
                  <JacoButton
                    tone="success"
                    disabled={saving || !absenceComplete}
                    onClick={saveAbsence}
                  >
                    {absence.id ? "Сохранить" : "Добавить отсутствие"}
                  </JacoButton>
                  {absence.id ? (
                    <JacoButton
                      tone="danger"
                      disabled={saving}
                      onClick={() => setAbsence(emptyAbsence())}
                    >
                      Отмена
                    </JacoButton>
                  ) : null}
                </Stack>
              </Grid>
            </Grid>
          ) : null}
          <AbsenceTable
            rows={absences}
            canEdit={canEditAbsences}
            saving={saving}
            onEdit={(item) =>
              setAbsence({
                id: item.id,
                type: String(item.type),
                date_start: item.date_start || "",
                date_end: item.date_end || "",
                comment: item.comment || "",
              })
            }
            onDelete={deleteAbsence}
          />
        </Stack>
      ) : null}

      <StaffScheduleResponsiveModal
        open={dismissalOpen && canDismissEmployee}
        onClose={saving ? undefined : () => setDismissalOpen(false)}
        title="Уволить сотрудника"
        maxWidth="sm"
        paperSx={{ maxWidth: 520 }}
        contentSx={{ px: 2.5, pt: 2.5, pb: 2 }}
        actionsSx={{ px: 2.5, pt: 1, pb: 2.5 }}
        actions={
          <Stack
            direction="row"
            spacing={1}
            sx={{ width: "100%", justifyContent: "flex-end" }}
          >
            <JacoButton
              tone="danger"
              disabled={saving}
              onClick={() => setDismissalOpen(false)}
            >
              Отмена
            </JacoButton>
            <JacoButton
              tone="danger"
              loading={saving}
              disabled={saving || !dismissalComplete}
              onClick={dismissEmployee}
            >
              Подтвердить увольнение
            </JacoButton>
          </Stack>
        }
      >
        <Stack
          spacing={2}
          data-staff-schedule-dismissal
          sx={{ pt: 1 }}
        >
          {error && dismissalOpen ? <JacoAlert severity="error">{error}</JacoAlert> : null}
          <JacoDatePicker
            label="С какого дня сотрудник уже не работает"
            value={dismissalDate}
            minDate={dayjs()}
            disabled={saving}
            onChange={(value) =>
              setDismissalDate(value?.isValid() ? value.format("YYYY-MM-DD") : "")
            }
          />
          <JacoTextInput
            label="Причина увольнения"
            value={dismissalReason}
            multiline
            minRows={4}
            disabled={saving}
            onChange={(event) => setDismissalReason(event.target.value)}
          />
          <JacoAlert severity="warning">
            Будущие плановые смены с указанной даты будут удалены. Отработанные часы и история
            выплат сохранятся.
          </JacoAlert>
        </Stack>
      </StaffScheduleResponsiveModal>
      <ConfirmDialog />
    </Stack>
  );
}
