"use client";

import CloseIcon from "@mui/icons-material/Close";
import { Dialog, DialogTitle, IconButton, useMediaQuery, useTheme } from "@mui/material";
import { uiColors, uiRadii } from "@/design-system/shared/ui";

// The import tables need the full viewport on phones, unlike the shared bottom-sheet modal.
export default function DDSModal({
  open = false,
  onClose,
  title,
  fullWidth = true,
  maxWidth = "xl",
  scroll = "body",
  containedDesktopScroll = false,
  desktopMaxHeight = "80dvh",
  children,
  slotProps,
  ...props
}) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth={fullScreen ? false : fullWidth}
      fullScreen={fullScreen}
      maxWidth={fullScreen ? false : maxWidth}
      scroll={containedDesktopScroll && !fullScreen ? "paper" : scroll}
      slotProps={{
        ...slotProps,
        paper: {
          ...slotProps?.paper,
          sx: {
            borderRadius: fullScreen ? 0 : uiRadii.lg,
            ...(fullScreen
              ? { width: "100%", maxWidth: "none", margin: 0, boxSizing: "border-box" }
              : {}),
            ...(containedDesktopScroll && !fullScreen
              ? { maxHeight: desktopMaxHeight, display: "flex", flexDirection: "column" }
              : {}),
            ...slotProps?.paper?.sx,
          },
        },
      }}
      {...props}
    >
      {title ? <DialogTitle sx={{ pr: 6, fontWeight: 600 }}>{title}</DialogTitle> : null}
      <IconButton
        aria-label="закрыть"
        onClick={onClose}
        size="small"
        sx={{ position: "absolute", right: 8, top: 8, color: uiColors.textMuted }}
      >
        <CloseIcon fontSize="small" />
      </IconButton>
      {children}
    </Dialog>
  );
}
