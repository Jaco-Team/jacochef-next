import { useId } from "react";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CloseIcon from "@mui/icons-material/Close";
import {
  Box,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  SwipeableDrawer,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { uiColors, uiRadii } from "../tokens";

function ModalTitle({ title, onBack }) {
  if (!onBack) {
    return title;
  }

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
      <IconButton
        aria-label="назад"
        onClick={onBack}
        size="small"
        sx={{ color: "#6B7280", flexShrink: 0 }}
      >
        <ArrowBackIcon fontSize="small" />
      </IconButton>
      <Typography
        component="span"
        sx={{
          fontSize: 18,
          lineHeight: 1.25,
          fontWeight: 700,
          color: "#1F2937",
          wordBreak: "break-word",
        }}
      >
        {title}
      </Typography>
    </Box>
  );
}

export default function JacoModal({
  open,
  onClose,
  title,
  onBack = null,
  maxWidth = "md",
  children,
  actions = null,
  titleSx,
  titleContainerSx,
  contentSx,
  paperSx,
  actionsSx,
  closeButtonSx,
  mobileCloseLabel = null,
  contentWrapper = true,
  containedDesktopScroll = false,
  desktopMaxHeight = "80dvh",
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const mobileTitleId = useId();
  const titleNode = (
    <ModalTitle
      title={title}
      onBack={onBack}
    />
  );

  if (isMobile) {
    return (
      <SwipeableDrawer
        anchor="bottom"
        open={open}
        onClose={onClose}
        onOpen={() => {}}
        disableDiscovery
        disableSwipeToOpen
        slotProps={{
          paper: {
            ...(mobileCloseLabel ? { "aria-labelledby": mobileTitleId } : {}),
            sx: {
              borderTopLeftRadius: uiRadii.sheet,
              borderTopRightRadius: uiRadii.sheet,
              maxHeight: "88vh",
              overflow: "hidden",
              outline: "none",
              ...paperSx,
            },
          },
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateRows: actions ? "auto minmax(0, 1fr) auto" : "auto minmax(0, 1fr)",
            maxHeight: "88vh",
          }}
        >
          <Box
            component={mobileCloseLabel ? "header" : "div"}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              px: 2,
              py: mobileCloseLabel ? 0.5 : 1.5,
              borderBottom: `1px solid ${uiColors.borderLight}`,
              backgroundColor: uiColors.surface,
              ...titleContainerSx,
            }}
          >
            {mobileCloseLabel ? (
              <>
                <Box
                  id={mobileTitleId}
                  sx={{
                    flex: "1 1 auto",
                    minWidth: 0,
                    height: "auto",
                    typography: "subtitle2",
                    fontSize: 16,
                    fontWeight: 600,
                    lineHeight: 1.4,
                  }}
                >
                  {titleNode}
                </Box>
                <IconButton
                  aria-label={mobileCloseLabel}
                  onClick={onClose}
                  size="small"
                  sx={{
                    flexShrink: 0,
                    width: 44,
                    height: 44,
                    p: 0,
                    color: "#A6A6A6",
                    ...closeButtonSx,
                  }}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </>
            ) : (
              titleNode
            )}
          </Box>
          {contentWrapper ? (
            <Box
              sx={{
                overflowY: "auto",
                px: 2,
                pt: 2,
                pb: "calc(env(safe-area-inset-bottom, 0px) + 16px)",
                ...contentSx,
              }}
            >
              {children}
            </Box>
          ) : (
            children
          )}
          {actions ? (
            <Box
              sx={{
                px: 2,
                pt: 1.5,
                pb: "calc(env(safe-area-inset-bottom, 0px) + 16px)",
                borderTop: `1px solid ${uiColors.borderLight}`,
                backgroundColor: uiColors.surface,
                ...actionsSx,
              }}
            >
              {actions}
            </Box>
          ) : null}
        </Box>
      </SwipeableDrawer>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth={maxWidth}
      scroll="paper"
      slotProps={{
        paper: {
          sx: {
            borderRadius: uiRadii.lg,
            maxHeight: containedDesktopScroll ? desktopMaxHeight : "calc(100% - 48px)",
            ...(containedDesktopScroll
              ? {
                  display: "flex",
                  flexDirection: "column",
                }
              : {}),
            outline: "none",
            ...paperSx,
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          px: 2.5,
          py: 1.5,
          borderBottom: `1px solid ${uiColors.borderLight}`,
          backgroundColor: "#F7F7F7",
          flexShrink: 0,
          ...titleContainerSx,
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            minWidth: 0,
            width: "100%",
          }}
        >
          {onBack ? (
            <IconButton
              aria-label="назад"
              onClick={onBack}
              size="small"
              sx={{ mt: 0.25, flexShrink: 0, color: "#6B7280" }}
            >
              <ArrowBackIcon fontSize="small" />
            </IconButton>
          ) : null}
          <Typography
            component="span"
            sx={{
              flex: "1 1 auto",
              minWidth: 0,
              fontSize: { xs: 16, sm: 16 },
              lineHeight: 1.25,
              fontWeight: 400,
              color: "#666666",
              wordBreak: "break-word",
              ...titleSx,
            }}
          >
            {title}
          </Typography>
          <IconButton
            aria-label="закрыть"
            onClick={onClose}
            size="small"
            sx={{
              flexShrink: 0,
              alignSelf: "center",
              color: "#A6A6A6",
              p: 0,
              mr: -0.25,
              ...closeButtonSx,
            }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </DialogTitle>
      {contentWrapper ? (
        <DialogContent
          sx={{
            p: 0,
            backgroundColor: "#FFFFFF",
            ...(containedDesktopScroll
              ? {
                  flex: "1 1 auto",
                  minHeight: 0,
                  overflowY: "auto",
                }
              : {}),
          }}
        >
          <Box
            sx={{
              px: 3,
              pt: 2.5,
              pb: 2,
              backgroundColor: "#FFFFFF",
              ...contentSx,
            }}
          >
            {children}
          </Box>
        </DialogContent>
      ) : (
        children
      )}
      {actions ? (
        <DialogActions
          sx={{
            px: 3,
            py: 2,
            borderTop: `1px solid ${uiColors.borderLight}`,
            flexShrink: 0,
            ...actionsSx,
          }}
        >
          {actions}
        </DialogActions>
      ) : null}
    </Dialog>
  );
}
