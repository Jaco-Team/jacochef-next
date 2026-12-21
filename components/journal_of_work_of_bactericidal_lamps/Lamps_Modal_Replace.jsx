"use client";

import dayjs from "dayjs";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";

import { JacoDatePicker } from "@/design-system/shared/ui";
import isJournalId from "./isJournalId";

export default function Lamps_Modal_Replace({
  open,
  onClose,
  lamp,
  canEditPastDate,
  replace,
  fullScreen,
  showAlert,
}) {
  const [date, setDate] = useState(() => dayjs());
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    if (open) setDate(dayjs());
  }, [open, lamp]);

  const today = dayjs().startOf("day");
  const accessMinDate = canEditPastDate ? undefined : today.subtract(1, "day");
  const installationDay = typeof lamp?.installed_at === "string" ? lamp.installed_at.slice(0, 10) : "";
  const installed = dayjs(installationDay);
  const installedAt = installed.isValid() && installed.format("YYYY-MM-DD") === installationDay
    ? installed
    : null;
  const minDate =
    installedAt && (!accessMinDate || installedAt.isAfter(accessMinDate))
      ? installedAt
      : accessMinDate;
  const dateLabel = date?.isValid?.() ? date.format("DD.MM") : "даты замены";

  const handleReplace = useCallback(async () => {
    if (!open || savingRef.current || !isJournalId(lamp?.id)) return;

    if (!date || !date.isValid()) {
      showAlert?.("Укажите корректную дату замены");
      return;
    }
    if (installedAt && date.isBefore(installedAt, "day")) {
      showAlert?.("Дата замены не может быть раньше даты установки");
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    try {
      await replace({ lamp_id: lamp.id, date: date.format("YYYY-MM-DD") });
    } catch {
      showAlert?.("Не удалось заменить лампу");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }, [date, installedAt, lamp, open, replace, showAlert]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle
        component="div"
        sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
      >
        <Typography
          component="h2"
          variant="h6"
        >
          Замена лампы
        </Typography>
        <IconButton
          aria-label="Закрыть"
          onClick={onClose}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            p: 2,
            borderRadius: 2,
            bgcolor: "#F6F6F7",
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              variant="caption"
              color="text.secondary"
            >
              Снимаем
            </Typography>
            <Typography sx={{ fontWeight: 700 }}>
              №{lamp?.number ?? ""} · {lamp?.place ?? ""}
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
            >
              {lamp?.name ?? ""}
            </Typography>
          </Box>
          <ArrowForwardIcon
            color="action"
            aria-hidden="true"
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              variant="caption"
              color="text.secondary"
            >
              Ставим
            </Typography>
            <Typography sx={{ fontWeight: 700 }}>Новая лампа на то же место</Typography>
            <Typography
              variant="body2"
              color="text.secondary"
            >
              Номер, модель и ресурс сохранятся
            </Typography>
          </Box>
        </Box>

        <JacoDatePicker
          label="Дата замены"
          value={date}
          onChange={(value) => setDate(value ? dayjs(value) : null)}
          minDate={minDate}
          maxDate={today}
        />

        <Box
          component="ul"
          sx={{ m: 0, pl: 2.5, color: "text.secondary", typography: "body2" }}
        >
          <li>Записи до {dateLabel} останутся у старой лампы.</li>
          <li>С {dateLabel} записи вносятся только в новую.</li>
          <li>Другую модель новой лампы задайте после замены через «Изменить».</li>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
        <Button
          variant="outlined"
          color="inherit"
          onClick={onClose}
        >
          Отмена
        </Button>
        <Button
          variant="contained"
          color="warning"
          disabled={!open || isSaving || !isJournalId(lamp?.id)}
          onClick={handleReplace}
        >
          Заменить лампу
        </Button>
      </DialogActions>
    </Dialog>
  );
}
