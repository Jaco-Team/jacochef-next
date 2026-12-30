"use client";

import dayjs from "dayjs";
import { useCallback, useRef, useState } from "react";
import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Button,
  IconButton,
  Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import CloseIcon from "@mui/icons-material/Close";

import DateWithEditableTimePicker from "./DateWithEditableTimePicker";
import { MyDateTimePickerNew, MyTextInput } from "@/ui/Forms";
import { useConfirm } from "@/src/hooks/useConfirm";
import isJournalId from "./isJournalId";

const initialTime = (value) => (value ? dayjs(value) : null);

export default function Lamps_Modal_Add_Active({
  open,
  onClose,
  add,
  changeLamp,
  itemEdit,
  typeActive,
  fullScreen,
  showAlert,
}) {
  const [state, setState] = useState({ time_start: null, time_end: null });
  const actionPending = useRef(false);
  const [isActionPending, setIsActionPending] = useState(false);

  const { ConfirmDialog, withConfirm } = useConfirm();

  // Инициализируем пикеры до их первого рендера, сохраняя блокировку текущего запроса.
  if (state.open !== open || state.itemEdit !== itemEdit || state.typeActive !== typeActive) {
    setState({
      open,
      itemEdit,
      typeActive,
      time_start: open ? initialTime(itemEdit?.time_start) : state.time_start,
      time_end: open ? initialTime(itemEdit?.time_end) : state.time_end,
    });
  }

  const isEdit = typeActive === "edit";
  const lampName = itemEdit?.name ?? "";
  const activationId = isEdit ? itemEdit?.id : "";
  const lampId = isEdit ? itemEdit?.lamp_id : itemEdit?.id;
  const hasValidIds =
    isJournalId(lampId) && (isEdit ? isJournalId(activationId) : typeActive === "new");
  const canReplace = hasValidIds && Number(itemEdit?.is_active ?? 1) === 1;

  const runAction = useCallback(
    async (callback, errorText) => {
      if (actionPending.current) return;

      actionPending.current = true;
      setIsActionPending(true);

      try {
        await callback();
      } catch {
        showAlert(errorText);
      } finally {
        actionPending.current = false;
        setIsActionPending(false);
      }
    },
    [showAlert],
  );

  const handleAdd = useCallback(
    (event) => {
      if (!open || actionPending.current || !hasValidIds) return;

      const { time_start, time_end } = state;

      if (!time_start || !time_end) {
        showAlert("Выберите оба времени!");
        return;
      }

      if (!time_start.isValid()) {
        showAlert("Укажите корректные дату и время начала работы");
        return;
      }

      if (!time_end.isValid()) {
        showAlert("Укажите корректные дату и время окончания работы");
        return;
      }

      const diff = time_end.diff(time_start, "minute");

      if (diff <= 0) {
        showAlert("Конечное время должно быть позже начального!");
        return;
      }

      withConfirm(
        () =>
          runAction(
            () =>
              add({
                id: activationId,
                lamp_id: lampId,
                time_start: dayjs(time_start).format("YYYY-MM-DD HH:mm"),
                time_end: dayjs(time_end).format("YYYY-MM-DD HH:mm"),
              }),
            "Не удалось сохранить активацию",
          ),
        `Подтверждаете ${isEdit ? "сохранение изменений" : "добавление"} "${lampName}"?`,
      )(event);
    },
    [
      activationId,
      add,
      hasValidIds,
      isEdit,
      lampId,
      lampName,
      open,
      runAction,
      showAlert,
      state,
      withConfirm,
    ],
  );

  const handleChangeLamp = useCallback(
    () => runAction(() => changeLamp({ lamp_id: lampId }), "Не удалось заменить лампу"),
    [changeLamp, runAction, lampId],
  );

  const changeDateRange = useCallback((key, newValue) => {
    setState((prev) => {
      const next = { ...prev, [key]: newValue ?? null };

      if (prev.typeActive === "new" && key === "time_start" && !prev.time_end && newValue) {
        next.time_end = dayjs(newValue).add(1, "hour");
      }

      return next;
    });
  }, []);

  return (
    <>
      <ConfirmDialog />

      <Dialog
        open={open}
        onClose={onClose}
        fullScreen={fullScreen}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle
          component="div"
          sx={{ display: "flex", justifyContent: "space-between" }}
        >
          <Typography
            component="h2"
            variant="h6"
          >
            {isEdit ? "Редактирование" : "Добавление"} активации
          </Typography>
          <IconButton onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ py: 2 }}>
          <Grid
            container
            spacing={3}
          >
            <Grid
              size={12}
              sx={{ mt: 2 }}
            >
              <MyTextInput
                label="Лампа"
                value={lampName}
                className="disabled_input"
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              {typeActive === "new" ? (
                <MyDateTimePickerNew
                  value={state.time_start}
                  func={(v) => changeDateRange("time_start", v)}
                  label="Время начала работы"
                />
              ) : (
                <DateWithEditableTimePicker
                  value={state.time_start}
                  onChange={(v) => changeDateRange("time_start", v)}
                  labelDate="Дата начала работы"
                  labelTime="Время начала"
                />
              )}
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              {typeActive === "new" ? (
                <MyDateTimePickerNew
                  value={state.time_end}
                  func={(v) => changeDateRange("time_end", v)}
                  label="Время окончания работы"
                />
              ) : (
                <DateWithEditableTimePicker
                  value={state.time_end}
                  onChange={(v) => changeDateRange("time_end", v)}
                  labelDate="Дата окончания работы"
                  labelTime="Время окончания"
                />
              )}
            </Grid>
          </Grid>
        </DialogContent>

        <DialogActions
          sx={{ justifyContent: canReplace ? "space-between" : "flex-end", px: 3, pb: 2 }}
        >
          {canReplace && (
            <Button
              variant="contained"
              color="warning"
              disabled={!open || isActionPending}
              onClick={withConfirm(handleChangeLamp, `Точно хотите ЗАМЕНИТЬ лампу "${lampName}"?`)}
            >
              Замена лампы
            </Button>
          )}

          <Button
            variant="contained"
            disabled={!open || isActionPending || !hasValidIds}
            onClick={handleAdd}
          >
            {isEdit ? "Сохранить" : "Добавить"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
