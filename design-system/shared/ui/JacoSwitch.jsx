import { Switch } from "@mui/material";

import { uiColors, uiRadii } from "../tokens";

export default function JacoSwitch({ size = "medium", sx, ...props }) {
  const isSmall = size === "small";
  return (
    <Switch
      {...props}
      size={size}
      sx={{
        width: isSmall ? 40 : 58,
        height: isSmall ? 24 : 34,
        p: 0,
        "& .MuiSwitch-switchBase": {
          p: isSmall ? "4px" : "3px",
          color: uiColors.surface,
          "&.Mui-checked": {
            transform: isSmall ? "translateX(16px)" : "translateX(24px)",
            color: uiColors.surface,
            "& + .MuiSwitch-track": {
              bgcolor: uiColors.primary,
              borderColor: uiColors.primary,
              opacity: 1,
            },
          },
          "&.Mui-disabled": {
            color: uiColors.surface,
            "& + .MuiSwitch-track": { opacity: 0.55 },
          },
        },
        "& .MuiSwitch-thumb": {
          width: isSmall ? 16 : 28,
          height: isSmall ? 16 : 28,
          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.18)",
        },
        "& .MuiSwitch-track": {
          boxSizing: "border-box",
          border: "1px solid #D9D9D9",
          borderRadius: uiRadii.full,
          bgcolor: "#F1F1F1",
          opacity: 1,
        },
        ...sx,
      }}
    />
  );
}
