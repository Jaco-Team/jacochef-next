import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { Stack, Typography } from "@mui/material";
import {
  JacoAlert,
  JacoButton,
  JacoDatePicker,
  JacoModal,
  JacoTextInput,
} from "@/design-system/shared/ui";

export default function EmployeeDismissalDialog({ open, onClose, onSubmit, personName }) {
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setDate(dayjs().format("YYYY-MM-DD"));
      setReason("");
      setError("");
    }
  }, [open]);

  const submit = async () => {
    if (saving || !date || !dayjs(date).isValid() || !reason.trim()) return;
    setSaving(true);
    setError("");
    try {
      await onSubmit({ date_start_day: date, textDel: reason.trim() });
      onClose();
    } catch (failure) {
      setError(failure?.message || "Не удалось уволить сотрудника");
    } finally {
      setSaving(false);
    }
  };

  return (
    <JacoModal
      open={open}
      onClose={saving ? undefined : onClose}
      title="Уволить сотрудника"
      maxWidth="sm"
      actions={
        <Stack
          direction="row"
          spacing={1}
        >
          <JacoButton
            tone="secondary"
            disabled={saving}
            onClick={onClose}
          >
            Отмена
          </JacoButton>
          <JacoButton
            tone="danger"
            loading={saving}
            disabled={saving || !date || !dayjs(date).isValid() || !reason.trim()}
            onClick={submit}
          >
            Подтвердить увольнение
          </JacoButton>
        </Stack>
      }
    >
      <Stack spacing={2}>
        {personName ? <Typography fontWeight={700}>{personName}</Typography> : null}
        {error ? <JacoAlert severity="error">{error}</JacoAlert> : null}
        <JacoDatePicker
          label="С какого дня сотрудник уже не работает"
          value={date}
          minDate={dayjs()}
          disabled={saving}
          onChange={(value) => setDate(value?.isValid() ? value.format("YYYY-MM-DD") : "")}
          slotProps={{
            textField: { helperText: "Последний рабочий день — накануне указанной даты" },
          }}
        />
        <JacoTextInput
          label="Причина увольнения"
          value={reason}
          multiline
          minRows={2}
          disabled={saving}
          onChange={(event) => setReason(event.target.value)}
        />
        <JacoAlert severity="warning">
          Будущие плановые смены с указанной даты будут удалены. Отработанные часы и история выплат
          сохранятся.
        </JacoAlert>
      </Stack>
    </JacoModal>
  );
}
