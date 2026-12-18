"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import { JacoButton, JacoModal } from "@/design-system/shared/ui";

// Retain the module's cancellable delay after confirming a bulk or destructive action.
export function useDDSConfirm() {
  const [dialog, setDialog] = useState({
    open: false,
    message: "Подтвердите действие",
    remaining: 0,
  });
  const actionRef = useRef(null);
  const timerRef = useRef(null);
  const countdownTextRef = useRef(null);
  const lockedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    lockedRef.current = false;
  }, []);

  const cancel = useCallback(() => {
    clearTimer();
    actionRef.current = null;
    setDialog((current) => ({ ...current, open: false }));
  }, [clearTimer]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const withConfirm = useCallback(
    (callback, message = "Подтвердите действие", delay = 0) =>
      (...args) => {
        const event = args[0];
        event?.stopPropagation?.();
        event?.preventDefault?.();
        event?.persist?.();
        if (lockedRef.current) return;
        actionRef.current = () => callback?.(...args);
        setDialog({ open: true, message, delay: Number(delay) || 0 });
      },
    [],
  );

  const accept = () => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    const fire = () => {
      const action = actionRef.current;
      actionRef.current = null;
      clearTimer();
      setDialog((current) => ({ ...current, open: false }));
      action?.();
    };
    if (dialog.delay <= 0) return fire();
    let remaining = dialog.delay;
    if (countdownTextRef.current)
      countdownTextRef.current.textContent = `Можно отменить: ${remaining} сек.`;
    timerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) fire();
      else if (countdownTextRef.current)
        countdownTextRef.current.textContent = `Можно отменить: ${remaining} сек.`;
    }, 1000);
  };

  const ConfirmDialog = () => (
    <JacoModal
      open={dialog.open}
      onClose={cancel}
      title="Требуется подтверждение"
      maxWidth="xs"
      actions={
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, width: "100%" }}>
          <JacoButton
            tone="secondary"
            onClick={cancel}
          >
            Отмена
          </JacoButton>
          <JacoButton
            tone="danger"
            onClick={accept}
            disabled={lockedRef.current}
          >
            ОК
          </JacoButton>
        </Box>
      }
    >
      <Typography>{dialog.message}</Typography>
      <Typography
        ref={countdownTextRef}
        variant="body2"
        sx={{ minHeight: 20 }}
      />
    </JacoModal>
  );

  return { withConfirm, ConfirmDialog };
}
