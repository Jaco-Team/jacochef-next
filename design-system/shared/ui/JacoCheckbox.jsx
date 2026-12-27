import { Box, Checkbox as MuiCheckbox } from "@mui/material";
import { uiColors, uiRadii, uiStateColors } from "../tokens";

function EmptyIcon({ size }) {
  return (
    <Box
      className="JacoCheckbox-icon"
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        boxSizing: "border-box",
        border: `1px solid ${uiColors.border}`,
        borderRadius: uiRadii.xs,
        backgroundColor: uiColors.surface,
      }}
    />
  );
}

function CheckedIcon({ size }) {
  return (
    <Box
      className="JacoCheckbox-icon JacoCheckbox-icon--checked"
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        boxSizing: "border-box",
        border: `1px solid ${uiColors.primary}`,
        borderRadius: uiRadii.xs,
        backgroundColor: uiColors.primary,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        "&::after": {
          content: '""',
          width: 10,
          height: 6,
          borderLeft: "2px solid #FFFFFF",
          borderBottom: "2px solid #FFFFFF",
          transform: "rotate(-45deg)",
          mt: "-2px",
        },
      }}
    />
  );
}

function IndeterminateIcon({ size }) {
  return (
    <Box
      className="JacoCheckbox-icon JacoCheckbox-icon--indeterminate"
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        boxSizing: "border-box",
        border: `1px solid ${uiColors.primary}`,
        borderRadius: uiRadii.xs,
        backgroundColor: uiColors.primary,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        "&::after": {
          content: '""',
          width: 10,
          height: 2,
          backgroundColor: "#FFFFFF",
        },
      }}
    />
  );
}

export default function JacoCheckbox({ size = "medium", sx, ...props }) {
  const iconSize = size === "small" ? 20 : 24;

  return (
    <MuiCheckbox
      size={size}
      icon={<EmptyIcon size={iconSize} />}
      checkedIcon={<CheckedIcon size={iconSize} />}
      indeterminateIcon={<IndeterminateIcon size={iconSize} />}
      sx={[
        {
          flexShrink: 0,
          p: 0,
          "&.Mui-disabled": {
            color: uiStateColors.disabledText,
            "& .JacoCheckbox-icon": {
              borderColor: uiColors.border,
              backgroundColor: uiStateColors.disabledSurface,
            },
            "& .JacoCheckbox-icon--checked, & .JacoCheckbox-icon--indeterminate": {
              borderColor: uiColors.disabled,
              backgroundColor: uiColors.disabled,
            },
            "& .JacoCheckbox-icon--checked::after": {
              borderColor: uiStateColors.disabledText,
            },
            "& .JacoCheckbox-icon--indeterminate::after": {
              backgroundColor: uiStateColors.disabledText,
            },
          },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...props}
    />
  );
}
