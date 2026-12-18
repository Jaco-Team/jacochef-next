"use client";

import { useEffect, useState } from "react";
import { JacoButton, JacoModal, JacoTextInput } from "@/design-system/shared/ui";
import { Stack, Typography } from "@mui/material";

const DAYS_DEFAULT = "7";
export default function AdsSyncModal({ open, connection, onClose, onSubmit }) {
  const [days, setDays] = useState(DAYS_DEFAULT);

  useEffect(() => {
    if (open) setDays(DAYS_DEFAULT);
  }, [open]);

  const handleSubmit = () => {
    const n = Number(days);
    if (!Number.isFinite(n) || n < 1 || n > 90) return;
    onSubmit({ days: n });
  };

  return (
    <JacoModal
      open={open}
      onClose={onClose}
      mobileCloseLabel="Закрыть"
      maxWidth="xs"
      title="Синхронизировать Кабинет"
      actions={
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: "flex-end" }}
        >
          <JacoButton
            tone="secondary"
            onClick={onClose}
          >
            Отмена
          </JacoButton>
          <JacoButton
            tone="primary"
            onClick={handleSubmit}
          >
            Запустить
          </JacoButton>
        </Stack>
      }
    >
      <Stack
        spacing={2}
        sx={{
          mt: 1,
        }}
      >
        <Typography
          variant="body2"
          sx={{ opacity: 0.8 }}
        >
          Апи: {connection?.provider || "—"} • {connection?.name || connection?.id || "—"}
        </Typography>

        <JacoTextInput
          label="Дней (1..90)"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          slotProps={{ htmlInput: { inputMode: "numeric" } }}
        />
      </Stack>
    </JacoModal>
  );
}
