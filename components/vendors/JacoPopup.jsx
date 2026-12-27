"use client";
import { useId } from "react";
import {
  Box,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { uiColors, uiRadii } from "@/design-system/shared/tokens";

/** Окно формы поставщика: диалог на десктопе, полный экран на телефоне; действия закреплены снизу. */
export default function JacoPopup({
  open,
  onClose,
  title,
  children,
  actions = null,
  maxWidth = "md",
  contentSx,
  actionsSx,
}) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const titleId = useId();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      fullScreen={fullScreen}
      maxWidth={maxWidth}
      scroll="paper"
      aria-labelledby={titleId}
      slotProps={{
        paper: {
          sx: {
            borderRadius: fullScreen ? 0 : uiRadii.lg,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          },
        },
      }}
    >
      <DialogTitle
        id={titleId}
        sx={{
          px: 2.5,
          py: 1.5,
          flexShrink: 0,
          borderBottom: `1px solid ${uiColors.borderLight}`,
          backgroundColor: "#F7F7F7",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Box
            component="span"
            sx={{
              flex: 1,
              minWidth: 0,
              fontSize: 16,
              fontWeight: 400,
              lineHeight: 1.25,
              color: "#666666",
              wordBreak: "break-word",
            }}
          >
            {title}
          </Box>
          <IconButton
            aria-label="закрыть"
            onClick={onClose}
            size="small"
            sx={{ flexShrink: 0, color: "#A6A6A6", p: 0 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </DialogTitle>
      <DialogContent
        sx={{
          p: 0,
          flex: "1 1 auto",
          minHeight: 0,
          overflowY: "auto",
          backgroundColor: uiColors.surface,
        }}
      >
        <Box
          sx={[
            { px: 3, pt: 2.5, pb: 2 },
            ...(Array.isArray(contentSx) ? contentSx : contentSx ? [contentSx] : []),
          ]}
        >
          {children}
        </Box>
      </DialogContent>
      {actions ? (
        <DialogActions
          sx={[
            {
              px: 3,
              py: 2,
              borderTop: `1px solid ${uiColors.borderLight}`,
              ...(fullScreen ? { pb: "calc(env(safe-area-inset-bottom, 0px) + 16px)" } : {}),
            },
            ...(Array.isArray(actionsSx) ? actionsSx : actionsSx ? [actionsSx] : []),
            {
              position: "sticky",
              bottom: 0,
              flexShrink: 0,
              backgroundColor: uiColors.surface,
              zIndex: 1,
            },
          ]}
        >
          {actions}
        </DialogActions>
      ) : null}
    </Dialog>
  );
}
