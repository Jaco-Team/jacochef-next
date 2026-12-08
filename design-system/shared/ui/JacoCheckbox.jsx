import { Box, Checkbox as MuiCheckbox } from "@mui/material";
import { uiColors, uiRadii, uiStateColors } from "../tokens";

function EmptyIcon() {
  return (
    <Box
      className="JacoCheckbox-icon"
      sx={{
        width: 24,
        height: 24,
        border: `1px solid ${uiColors.border}`,
        borderRadius: uiRadii.xs,
        backgroundColor: uiColors.surface,
      }}
    />
  );
}

function CheckedIcon() {
  return (
    <Box
      className="JacoCheckbox-icon JacoCheckbox-icon--checked"
      sx={{
        width: 24,
        height: 24,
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

function IndeterminateIcon() {
  return (
    <Box
      className="JacoCheckbox-icon JacoCheckbox-icon--indeterminate"
      sx={{
        width: 24,
        height: 24,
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

export default function JacoCheckbox({ sx, ...props }) {
  return (
    <MuiCheckbox
      icon={<EmptyIcon />}
      checkedIcon={<CheckedIcon />}
      indeterminateIcon={<IndeterminateIcon />}
      sx={[
        {
          width: 24,
          height: 24,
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
