"use client";

import { useEffect, useState } from "react";
import { JacoButton, JacoModal, JacoTextInput } from "@/design-system/shared/ui";
import { Stack, Typography } from "@mui/material";

export default function AdsOauthCodeModal({ open, connection, onClose, onSubmit }) {
  const [code, setCode] = useState("");

  useEffect(() => {
    if (open) setCode("");
  }, [open]);

  const handleSubmit = () => {
    const v = code.trim();
    if (!v) return;
    onSubmit({ code: v });
  };

  return (
    <JacoModal
      open={open}
      onClose={onClose}
      mobileCloseLabel="Закрыть"
      maxWidth="sm"
      title="Обновить токены c OAuth Code"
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
            Отправить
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
          label="One-time code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
      </Stack>
    </JacoModal>
  );
}
