"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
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
import { MyTextInput } from "@/ui/Forms";
import { JacoCheckboxField } from "@/design-system/shared/ui";

const EMPTY_STATE = {
  active_id: "",
  number: "",
  name: "",
  resource: "",
  place: "",
};

export default function Lamps_Modal_Add(props) {
  const {
    open,
    onClose,
    add,
    lampEdit,
    fullScreen,
    showAlert,
    activeLamps = [],
    restorableLamps = [],
    onReplace,
    onRestore,
  } = props;

  const [form, setForm] = useState(EMPTY_STATE);
  const [isExtraConfirmed, setIsExtraConfirmed] = useState(false);
  const isNew = !lampEdit;
  const needsExtraConfirm = isNew && activeLamps.length > 0;
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!open) return;

    setIsExtraConfirmed(false);

    if (!lampEdit) {
      setForm(EMPTY_STATE);
      return;
    }

    setForm({
      active_id: lampEdit?.id ?? "",
      number: lampEdit?.number ?? "",
      name: lampEdit?.name ?? "",
      resource: lampEdit?.resource ?? "",
      place: lampEdit?.place ?? "",
    });
  }, [open, lampEdit]);

  const changeItem = useCallback((key, event) => {
    setForm((prev) => ({
      ...prev,
      [key]: event.target.value,
    }));
  }, []);

  const handleAdd = useCallback(async () => {
    if (savingRef.current) return;

    savingRef.current = true;
    setIsSaving(true);
    try {
      await add({
        id: form.active_id,
        number: form.number,
        name: form.name,
        resource: form.resource,
        place: form.place,
      });
    } catch {
      showAlert?.("Не удалось сохранить лампу");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }, [add, form, showAlert]);

  const handleClose = useCallback(() => {
    setForm(EMPTY_STATE);
    setIsExtraConfirmed(false);
    onClose();
  }, [onClose]);

  const lampLabel = (lamp) =>
    [`№${lamp?.number ?? ""}`, lamp?.place, lamp?.name].filter(Boolean).join(" · ");

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="md"
    >
      <DialogTitle>
        <Typography variant="h6">Добавление</Typography>
        <IconButton
          onClick={handleClose}
          style={{ cursor: "pointer", position: "absolute", top: 0, right: 0, padding: 20 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {isNew && (activeLamps.length > 0 || restorableLamps.length > 0) && (
          <Box
            sx={{
              mt: 1,
              mb: 2,
              p: 2,
              display: "flex",
              flexDirection: "column",
              gap: 1.25,
              borderRadius: 2,
              border: "1px solid #F2C98A",
              bgcolor: "#FFF6E8",
              color: "#5C3800",
            }}
          >
            <Typography sx={{ fontWeight: 700 }}>Это замена старой лампы?</Typography>
            <Typography variant="body2">
              Новая лампа — это ещё одна колонка в журнале. Если вы поменяли лампу на том же месте,
              нажмите «Заменить» у неё — история сохранится.
            </Typography>
            {activeLamps.map((lamp) => (
              <Box
                key={`active-${lamp.id}`}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1.5,
                  px: 1.5,
                  py: 1,
                  borderRadius: 1.5,
                  bgcolor: "#FFFFFF",
                  color: "text.primary",
                }}
              >
                <Typography variant="body2">{lampLabel(lamp)}</Typography>
                <Button
                  variant="outlined"
                  color="warning"
                  size="small"
                  onClick={() => onReplace?.(lamp)}
                >
                  Заменить
                </Button>
              </Box>
            ))}
            {restorableLamps.map((lamp) => (
              <Box
                key={`restorable-${lamp.id}`}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1.5,
                  px: 1.5,
                  py: 1,
                  borderRadius: 1.5,
                  bgcolor: "#FFFFFF",
                  color: "text.secondary",
                }}
              >
                <Typography variant="body2">{lampLabel(lamp)} — выведена из журнала</Typography>
                <Button
                  variant="outlined"
                  color="inherit"
                  size="small"
                  onClick={() => onRestore?.(lamp)}
                >
                  Вернуть в журнал
                </Button>
              </Box>
            ))}
          </Box>
        )}

        <Grid
          container
          spacing={3}
          sx={{ mt: 1 }}
        >
          <Grid size={12}>
            <MyTextInput
              label="Порядковый номер"
              value={form.number}
              func={(e) => changeItem("number", e)}
            />
          </Grid>

          <Grid size={12}>
            <MyTextInput
              label="Модель"
              value={form.name}
              func={(e) => changeItem("name", e)}
            />
          </Grid>

          <Grid size={12}>
            <MyTextInput
              label="Ресурс (часов)"
              type="number"
              value={form.resource}
              func={(e) => changeItem("resource", e)}
            />
          </Grid>

          <Grid size={12}>
            <MyTextInput
              label="Где размещена"
              value={form.place}
              func={(e) => changeItem("place", e)}
            />
          </Grid>
        </Grid>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, gap: 2, flexWrap: "wrap" }}>
        {needsExtraConfirm && (
          <JacoCheckboxField
            checked={isExtraConfirmed}
            onChange={(event) => setIsExtraConfirmed(event.target.checked)}
            label={`Это дополнительная лампа, в кафе их станет ${activeLamps.length + 1}. Старую лампу я не менял.`}
            sx={{ flex: "1 1 320px" }}
          />
        )}
        <Button
          variant="contained"
          onClick={handleAdd}
          disabled={isSaving || (needsExtraConfirm && !isExtraConfirmed)}
        >
          Сохранить
        </Button>
      </DialogActions>
    </Dialog>
  );
}
