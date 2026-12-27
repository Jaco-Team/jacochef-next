import { Button as MuiButton, CircularProgress } from "@mui/material";
import { uiColors, uiControl, uiRadii, uiStateColors, uiTypography } from "../tokens";

const palettes = {
  primary: { color: uiColors.primary, hover: uiColors.primaryHover, soft: uiColors.primarySoft },
  success: { color: uiColors.success, hover: uiColors.successHover, soft: uiColors.successSoft },
  danger: { color: uiColors.danger, hover: uiColors.dangerHover, soft: uiColors.dangerSoft },
  warning: { color: uiColors.warning, hover: uiColors.warningHover, soft: uiColors.warningSoft },
  secondary: { color: uiColors.text, hover: uiColors.textStrong, soft: uiStateColors.hover },
};

function getVariantStyles(tone, variant) {
  const palette = palettes[tone === "outlinePrimary" ? "primary" : tone] ?? palettes.primary;
  if (variant === "text") {
    return {
      color: palette.color,
      backgroundColor: "transparent",
      "&:hover": { backgroundColor: palette.soft },
    };
  }
  if (variant === "outlined") {
    return {
      color: palette.color,
      borderColor: tone === "secondary" ? uiColors.border : palette.color,
      backgroundColor: uiColors.surface,
      "&:hover": {
        borderColor: tone === "secondary" ? uiColors.border : palette.hover,
        backgroundColor: palette.soft,
      },
    };
  }
  if (tone === "secondary") {
    return {
      color: uiColors.textStrong,
      backgroundColor: uiColors.surfaceMuted,
      "&:hover": { backgroundColor: uiColors.disabled },
    };
  }
  return {
    color: tone === "warning" ? uiColors.textStrong : uiColors.surface,
    backgroundColor: palette.color,
    "&:hover": { backgroundColor: palette.hover },
  };
}

export default function JacoButton({
  tone = "primary",
  compact = false,
  loading = false,
  disabled = false,
  sx,
  variant,
  children,
  onClick,
  ...props
}) {
  const resolvedVariant =
    variant || (tone === "secondary" || tone === "outlinePrimary" ? "outlined" : "contained");
  const toneStyles = getVariantStyles(tone, resolvedVariant);

  return (
    <MuiButton
      variant={resolvedVariant}
      disabled={loading || disabled}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : onClick}
      sx={{
        minHeight: compact ? uiControl.compactHeight : uiControl.height,
        px: compact ? 2 : 2.25,
        borderRadius: uiRadii.md,
        boxShadow: "none",
        textTransform: "none",
        fontWeight: uiTypography.bodyMedium.fontWeight,
        whiteSpace: "nowrap",
        "&:hover": {
          boxShadow: "none",
        },
        ...toneStyles,
        "&.Mui-disabled": loading
          ? {
              color: toneStyles.color,
              borderColor: resolvedVariant === "outlined" ? toneStyles.borderColor : "transparent",
              backgroundColor: toneStyles.backgroundColor,
            }
          : {
              color: uiStateColors.disabledText,
              borderColor: resolvedVariant === "outlined" ? uiColors.border : "transparent",
              backgroundColor:
                resolvedVariant === "contained" ? uiStateColors.disabledSurface : "transparent",
            },
        ...sx,
      }}
      {...props}
    >
      {loading ? (
        <CircularProgress
          size={18}
          color="inherit"
        />
      ) : (
        children
      )}
    </MuiButton>
  );
}
