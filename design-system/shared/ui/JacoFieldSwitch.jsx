import { Box, Stack, Typography } from "@mui/material";
import { uiColors, uiControl, uiRadii, uiTypography } from "../tokens";
import JacoSwitch from "./JacoSwitch";

export default function JacoFieldSwitch({
  label,
  checked,
  onChange,
  labelAction = null,
  action = null,
  size = "small",
  sx,
  ...props
}) {
  return (
    <Box
      sx={[
        {
          boxSizing: "border-box",
          minWidth: 0,
          minHeight: uiControl.height,
          borderRadius: uiRadii.md,
          border: `1px solid ${uiColors.border}`,
          backgroundColor: uiColors.surface,
          px: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      <Stack
        direction="row"
        spacing={0.5}
        sx={{ minWidth: 0, alignItems: "center" }}
      >
        <Typography sx={{ ...uiTypography.label, color: uiColors.text }}>{label}</Typography>
        {labelAction}
      </Stack>
      <Stack
        direction="row"
        spacing={0.5}
        sx={{
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        <JacoSwitch
          checked={checked}
          onChange={onChange}
          size={size}
          color="error"
          {...props}
        />
        {action}
      </Stack>
    </Box>
  );
}
