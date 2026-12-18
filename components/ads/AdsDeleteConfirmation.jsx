"use client";

import { useEffect, useRef, useState } from "react";
import { Stack, Typography } from "@mui/material";
import { JacoButton, JacoModal } from "@/design-system/shared/ui";

// Ads deletion keeps its existing cancellable delay after confirmation.
export default function AdsDeleteConfirmation({ open, onClose, onConfirm }) {
  const [remaining, setRemaining] = useState(null);
  const timerRef = useRef(null);
  const lockedRef = useRef(false);

  const clearTimer = () => {
    clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      clearTimer();
      lockedRef.current = false;
      setRemaining(null);
    }
  }, [open]);

  useEffect(() => () => clearInterval(timerRef.current), []);

  const cancel = () => {
    clearTimer();
    lockedRef.current = false;
    setRemaining(null);
    onClose();
  };

  const confirm = () => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    let seconds = 5;
    setRemaining(seconds);
    timerRef.current = setInterval(() => {
      seconds -= 1;
      setRemaining(seconds);
      if (seconds === 0) {
        clearTimer();
        onClose();
        onConfirm();
      }
    }, 1000);
  };

  return (
    <JacoModal
      open={open}
      onClose={cancel}
      title="Требуется подтверждение"
      maxWidth="xs"
      mobileCloseLabel="Отменить удаление"
      actions={
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: "flex-end" }}
        >
          <JacoButton
            tone="secondary"
            onClick={cancel}
            autoFocus
          >
            Отмена
          </JacoButton>
          <JacoButton
            tone="danger"
            onClick={confirm}
            disabled={remaining !== null}
          >
            ОК
          </JacoButton>
        </Stack>
      }
    >
      <Typography>Подтвердите удаление</Typography>
      <Typography
        variant="body2"
        sx={{ color: "text.secondary", minHeight: 20 }}
        aria-live="polite"
      >
        {remaining !== null ? `можно отменить ${remaining} сек. …` : ""}
      </Typography>
    </JacoModal>
  );
}
