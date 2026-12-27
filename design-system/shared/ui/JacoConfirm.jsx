import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import { uiColors, uiRadii } from "../tokens";
import JacoButton from "./JacoButton";
import JacoModal from "./JacoModal";

const DEFAULT_OPTIONS = {
  title: "Предупреждение",
  message: "Подтвердите действие",
  cancelLabel: "Нет",
  cancelTone: "secondary",
  confirmLabel: "ОК",
  tone: "danger",
  confirmTone: "secondary",
  delay: 0,
};

export function useJacoConfirm() {
  const resolverRef = useRef(null);
  const timerRef = useRef(null);
  const lockedRef = useRef(false);
  const countdownRef = useRef(null);
  const confirmButtonRef = useRef(null);
  const [state, setState] = useState({ open: false, ...DEFAULT_OPTIONS });

  const stopTimer = useCallback(() => {
    clearInterval(timerRef.current);
    timerRef.current = null;
    lockedRef.current = false;
    if (countdownRef.current) countdownRef.current.textContent = "";
    if (confirmButtonRef.current) confirmButtonRef.current.disabled = false;
  }, []);

  const close = useCallback(
    (result) => {
      stopTimer();
      setState((prev) => ({ ...prev, open: false }));
      resolverRef.current?.(result);
      resolverRef.current = null;
    },
    [stopTimer],
  );

  const confirm = useCallback(
    (options = {}) => {
      stopTimer();
      resolverRef.current?.(false);
      setState({ open: true, ...DEFAULT_OPTIONS, ...options });
      return new Promise((resolve) => {
        resolverRef.current = resolve;
      });
    },
    [stopTimer],
  );

  useEffect(
    () => () => {
      stopTimer();
      resolverRef.current?.(false);
      resolverRef.current = null;
    },
    [stopTimer],
  );

  const withConfirm = useCallback(
    (callback, options = {}, delay = 0) =>
      (...args) => {
        const event = args[0];
        event?.stopPropagation?.();
        event?.preventDefault?.();
        event?.persist?.();
        if (lockedRef.current) return;
        const resolvedOptions = typeof options === "string" ? { message: options, delay } : options;
        confirm(resolvedOptions).then((accepted) => {
          if (accepted) callback?.(...args);
        });
      },
    [confirm],
  );

  const handleConfirm = () => {
    if (lockedRef.current) return;
    const delay = Math.max(0, Math.ceil(Number(state.delay) || 0));
    if (!delay) return close(true);
    lockedRef.current = true;
    let remaining = delay;
    if (confirmButtonRef.current) confirmButtonRef.current.disabled = true;
    if (countdownRef.current)
      countdownRef.current.textContent = `Можно отменить: ${remaining} сек.`;
    timerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) close(true);
      else if (countdownRef.current)
        countdownRef.current.textContent = `Можно отменить: ${remaining} сек.`;
    }, 1000);
  };

  const handleCancel = () => close(false);

  const ConfirmDialog = useCallback(
    () => (
      <JacoModal
        open={state.open}
        onClose={handleCancel}
        title={state.title}
        maxWidth="xs"
        paperSx={{ borderRadius: uiRadii.lg }}
        contentSx={{ py: 3 }}
        actionsSx={{ justifyContent: "center", pt: 0, pb: 3, borderTop: "none" }}
        actions={
          <Box sx={{ display: "flex", justifyContent: "center", gap: 1.5, width: "100%" }}>
            <JacoButton
              tone={state.cancelTone}
              compact
              autoFocus={state.confirmTone === "danger"}
              onClick={handleCancel}
              sx={{ flex: "1 1 0", maxWidth: 160, minWidth: 0, fontWeight: 500, fontSize: 16 }}
            >
              {state.cancelLabel}
            </JacoButton>
            <JacoButton
              compact
              autoFocus={state.confirmTone !== "danger"}
              onClick={handleConfirm}
              ref={confirmButtonRef}
              tone={state.confirmTone}
              sx={{
                flex: "1 1 0",
                maxWidth: 160,
                minWidth: 0,
                fontWeight: 500,
                fontSize: 16,
                ...(state.confirmTone === "secondary"
                  ? {
                      border: "none",
                      backgroundColor: "#E5E5E5",
                      color: "#666666",
                      "&:hover": { backgroundColor: "#DCDCDC" },
                    }
                  : {}),
              }}
            >
              {state.confirmLabel}
            </JacoButton>
          </Box>
        }
      >
        {typeof state.message === "string" ? (
          <Typography
            sx={{ color: "#666666", fontSize: 20, textAlign: "center", lineHeight: 1.25 }}
          >
            {state.message}
          </Typography>
        ) : (
          state.message
        )}
        {Number(state.delay) > 0 && (
          <Typography
            ref={countdownRef}
            aria-live="polite"
            sx={{ color: uiColors.textMuted, textAlign: "center", mt: 1 }}
          />
        )}
      </JacoModal>
    ),
    [state, handleCancel, handleConfirm],
  );

  return { confirm, withConfirm, ConfirmDialog };
}
