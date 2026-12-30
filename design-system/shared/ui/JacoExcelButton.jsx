import { CircularProgress, Tooltip } from "@mui/material";
import ExcelIcon from "../icons/ExcelIcon";
import { uiColors, uiStateColors } from "../tokens";
import JacoIconButton from "./JacoIconButton";

export default function JacoExcelButton({
  appearance = "outlined",
  label = "Экспорт в Excel",
  disabled = false,
  loading = false,
  sx,
  ...props
}) {
  const filled = appearance === "filled";
  const inactive = disabled || loading;
  const foreground = inactive ? uiStateColors.disabledText : uiColors.successHover;
  const background = filled ? uiColors.successHover : uiColors.surface;
  const iconBackground = filled && !inactive ? uiColors.surface : foreground;
  const iconForeground = filled && !inactive ? uiColors.successHover : uiColors.surface;

  return (
    <Tooltip title={label}>
      <span>
        <JacoIconButton
          {...props}
          aria-label={label}
          aria-busy={loading || undefined}
          disabled={inactive}
          sx={{
            backgroundColor: inactive ? uiStateColors.disabledSurface : background,
            border: `1px solid ${inactive ? uiColors.border : uiColors.successHover}`,
            color: filled && !inactive ? uiColors.surface : foreground,
            "&:hover": {
              backgroundColor: filled ? uiColors.success : uiColors.successSoft,
            },
            ...sx,
          }}
        >
          {loading ? (
            <CircularProgress
              size={20}
              color="inherit"
            />
          ) : (
            <ExcelIcon
              bgColor={iconBackground}
              iconColor={iconForeground}
            />
          )}
        </JacoIconButton>
      </span>
    </Tooltip>
  );
}
