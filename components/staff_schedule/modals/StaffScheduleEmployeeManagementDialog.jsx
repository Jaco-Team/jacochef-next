import { useCallback, useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { Divider, Grid, Stack, Typography } from "@mui/material";
import {
  JacoAlert,
  JacoButton,
  JacoCheckboxField,
  JacoDatePicker,
  JacoSelect,
  JacoTextInput,
  useJacoConfirm,
} from "@/design-system/shared/ui";
import useApi from "@/src/hooks/useApi";
import EmployeeDismissalDialog from "@/components/employees/EmployeeDismissalDialog";
import StaffScheduleResponsiveModal from "./StaffScheduleResponsiveModal";

const emptyAbsence = () => ({ id: null, type: "", date_start: "", date_end: "", comment: "" });
const formatDate = (value) =>
  value && dayjs(value).isValid() ? dayjs(value).format("DD.MM.YYYY") : "—";

export default function StaffScheduleEmployeeManagementDialog({
  open,
  userId,
  personName,
  onClose,
  onChanged,
}) {
  const { api_laravel: employeeApi } = useApi("employees");
  const { api_laravel: scheduleApi } = useApi("staff_schedule");
  const { confirm, ConfirmDialog } = useJacoConfirm();
  const generation = useRef(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [official, setOfficial] = useState(false);
  const [officialDate, setOfficialDate] = useState(() => dayjs().format("YYYY-MM-DD"));
  const [absence, setAbsence] = useState(emptyAbsence);
  const [dismissalOpen, setDismissalOpen] = useState(false);
  const [canDismissFromSchedule, setCanDismissFromSchedule] = useState(false);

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
    setCanDismissFromSchedule(false);
    setSaving(false);
    setLoading(false);
    if (!open || !userId) return;
    setLoading(true);
    const load = async () => {
      try {
        const access = await scheduleApi("get_employee_management_access");
        if (current !== generation.current) return;
        if (access?.st !== true || !access.employees_module_access) {
          throw new Error(access?.text || "Нет доступа к модулю «Персонал»");
        }
        setCanDismissFromSchedule(access.can_dismiss_employee === true);
        const response = await readEmployee();
        if (current !== generation.current) return;
        setData(response);
        setOfficial(Number(response.user.acc_to_kas) === 1);
      } catch (failure) {
        if (current === generation.current)
          setError(
            failure?.response?.data?.text ||
              failure?.message ||
              "Не удалось загрузить данные сотрудника",
          );
      } finally {
        if (current === generation.current) setLoading(false);
      }
    };
    load();
    return () => {
      generation.current += 1;
    };
  }, [open, userId, readEmployee, scheduleApi]);

  const mutate = async (method, payload, successText, { throwOnFailure = false } = {}) => {
    if (
      method === "dismiss_employee" &&
      (!canDismissFromSchedule || !data?.permissions?.work?.edit)
    ) {
      throw new Error("Нет доступа к увольнению сотрудника из графика");
    }
    if (saving || loading) return false;
    const current = generation.current;
    setSaving(true);
    setError("");
    setMessage("");
    try {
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
      if (throwOnFailure) throw failure;
      return false;
    } finally {
      if (current === generation.current) setSaving(false);
    }
  };

  const saveAbsence = async () => {
    const selectedType = (Array.isArray(data?.absence_types) ? data.absence_types : []).find(
      (item) => String(item.id) === String(absence.type),
    );
    if (
      !selectedType ||
      !absence.date_start ||
      !absence.date_end ||
      absence.date_end < absence.date_start
    ) {
      setError("Укажите тип и корректный период отсутствия");
      return;
    }
    const ok = await mutate(
      absence.id ? "save_absence" : "add_absence",
      {
        id: absence.id,
        type: Number(selectedType.id),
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
      }))
    )
      return;
    if (current !== generation.current) return;
    const ok = await mutate("delete_absence", { id: item.id }, "Отсутствие удалено");
    if (ok && Number(absence.id) === Number(item.id)) setAbsence(emptyAbsence());
  };

  const canEditWork = Boolean(data?.permissions?.work?.edit);
  const canEditAbsences = Boolean(data?.permissions?.absences?.edit);
  const dismissed = Number(data?.user?.app_id) === 0;
  const canDismissEmployee = canDismissFromSchedule && canEditWork && !dismissed;
  const validOfficialDate =
    /^\d{4}-\d{2}-\d{2}$/.test(officialDate) &&
    dayjs(officialDate).isValid() &&
    dayjs(officialDate).format("YYYY-MM-DD") === officialDate &&
    !dayjs(officialDate).isBefore(dayjs(), "day");
  const saveOfficialEmployment = () => {
    if (
      !canEditWork ||
      dismissed ||
      !validOfficialDate ||
      official === (Number(data?.user?.acc_to_kas) === 1)
    )
      return;
    return mutate(
      "save_official_employment",
      { acc_to_kas: official ? 1 : 0, date_start_day: officialDate },
      "Изменение трудоустройства сохранено",
    );
  };
  const types = Array.isArray(data?.absence_types) ? data.absence_types : [];
  const absences = Array.isArray(data?.absence_history) ? data.absence_history : [];

  return (
    <>
      <StaffScheduleResponsiveModal
        open={open}
        onClose={saving || dismissalOpen ? undefined : onClose}
        title="Персонал"
        maxWidth="sm"
      >
        <Stack spacing={2}>
          {personName ? <Typography fontWeight={700}>{personName}</Typography> : null}
          {loading ? <Typography role="status">Загрузка данных сотрудника…</Typography> : null}
          {error ? <JacoAlert severity="error">{error}</JacoAlert> : null}
          {message ? <JacoAlert severity="success">{message}</JacoAlert> : null}
          {data?.permissions?.work?.view ? (
            <Stack spacing={1}>
              <JacoCheckboxField
                label="Официальное трудоустройство"
                checked={official}
                disabled={!canEditWork || saving || dismissed}
                onChange={(event) => setOfficial(event.target.checked)}
              />
              {canEditWork && !dismissed ? (
                <>
                  <JacoDatePicker
                    label="Дата применения изменений"
                    value={officialDate}
                    minDate={dayjs()}
                    disabled={saving}
                    onChange={(value) =>
                      setOfficialDate(value?.isValid() ? value.format("YYYY-MM-DD") : "")
                    }
                    slotProps={{
                      textField: {
                        helperText: "Сегодня — сразу, будущая дата — запланированное изменение",
                      },
                    }}
                  />
                  <JacoButton
                    disabled={
                      saving ||
                      !validOfficialDate ||
                      official === (Number(data.user.acc_to_kas) === 1)
                    }
                    onClick={saveOfficialEmployment}
                  >
                    Сохранить трудоустройство
                  </JacoButton>
                </>
              ) : null}
            </Stack>
          ) : null}
          {data?.permissions?.absences?.view ? (
            <Stack spacing={1.5}>
              <Divider />
              <Typography fontWeight={700}>Отсутствия</Typography>
              {!absences.length ? (
                <Typography color="text.secondary">Отсутствия не добавлены</Typography>
              ) : null}
              {absences.map((item) => (
                <Stack
                  key={item.id}
                  spacing={0.75}
                >
                  <Typography>
                    {item.absence_type} · {formatDate(item.date_start)} —{" "}
                    {formatDate(item.date_end)}
                  </Typography>
                  {item.comment ? <Typography variant="body2">{item.comment}</Typography> : null}
                  {canEditAbsences ? (
                    <Stack
                      direction="row"
                      spacing={1}
                    >
                      <JacoButton
                        compact
                        tone="secondary"
                        disabled={saving}
                        onClick={() =>
                          setAbsence({
                            id: item.id,
                            type: String(item.type),
                            date_start: item.date_start || "",
                            date_end: item.date_end || "",
                            comment: item.comment || "",
                          })
                        }
                      >
                        Изменить
                      </JacoButton>
                      <JacoButton
                        compact
                        tone="danger"
                        disabled={saving}
                        onClick={() => deleteAbsence(item)}
                      >
                        Удалить
                      </JacoButton>
                    </Stack>
                  ) : null}
                </Stack>
              ))}
              {canEditAbsences ? (
                <Stack spacing={1.5}>
                  <Typography fontWeight={700}>
                    {absence.id ? "Изменить отсутствие" : "Добавить отсутствие"}
                  </Typography>
                  <JacoSelect
                    label="Тип отсутствия"
                    options={types}
                    value={absence.type}
                    allowNone={false}
                    disabled={saving}
                    onChange={(event) =>
                      setAbsence((prev) => ({ ...prev, type: event.target.value }))
                    }
                  />
                  <Grid
                    container
                    spacing={1.5}
                  >
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <JacoDatePicker
                        label="Первый день отсутствия"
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
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <JacoDatePicker
                        label="Последний день отсутствия"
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
                  </Grid>
                  <JacoTextInput
                    label="Комментарий"
                    value={absence.comment}
                    multiline
                    minRows={2}
                    disabled={saving}
                    onChange={(event) =>
                      setAbsence((prev) => ({ ...prev, comment: event.target.value }))
                    }
                  />
                  <Stack
                    direction="row"
                    spacing={1}
                  >
                    <JacoButton
                      disabled={saving}
                      onClick={saveAbsence}
                    >
                      {absence.id ? "Сохранить отсутствие" : "Добавить отсутствие"}
                    </JacoButton>
                    {absence.id ? (
                      <JacoButton
                        tone="secondary"
                        disabled={saving}
                        onClick={() => setAbsence(emptyAbsence())}
                      >
                        Отмена
                      </JacoButton>
                    ) : null}
                  </Stack>
                </Stack>
              ) : null}
            </Stack>
          ) : null}
          {data?.permissions?.work?.view && (dismissed || canDismissEmployee) ? (
            <Stack spacing={1}>
              <Divider />
              {dismissed ? (
                <Typography>
                  Уволен{data.user.date_del ? ` с ${formatDate(data.user.date_del)}` : ""}
                </Typography>
              ) : canDismissEmployee ? (
                <JacoButton
                  tone="danger"
                  disabled={saving}
                  onClick={() => setDismissalOpen(true)}
                >
                  Уволить сотрудника
                </JacoButton>
              ) : null}
            </Stack>
          ) : null}
        </Stack>
      </StaffScheduleResponsiveModal>
      <EmployeeDismissalDialog
        open={dismissalOpen && canDismissEmployee}
        personName={personName}
        onClose={() => setDismissalOpen(false)}
        onSubmit={async (payload) => {
          await mutate("dismiss_employee", payload, "Увольнение сохранено", {
            throwOnFailure: true,
          });
        }}
      />
      <ConfirmDialog />
    </>
  );
}
