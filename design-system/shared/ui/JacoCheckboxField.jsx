import { FormControlLabel } from "@mui/material";

import JacoCheckbox from "./JacoCheckbox";
import { uiColors, uiStateColors, uiTypography } from "../tokens";

export default function JacoCheckboxField({
  checked,
  value,
  onChange,
  func,
  label,
  disabled,
  sx,
  checkboxSx,
  ...props
}) {
  return (
    <FormControlLabel
      control={
        <JacoCheckbox
          checked={Boolean(checked ?? value)}
          onChange={onChange ?? func}
          disabled={disabled}
          sx={checkboxSx}
        />
      }
      label={label}
      disabled={disabled}
      sx={[
        {
          m: 0,
          gap: 1,
          color: uiColors.textStrong,
          "& .MuiFormControlLabel-label": uiTypography.body,
          "&.Mui-disabled .MuiFormControlLabel-label": { color: uiStateColors.disabledText },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...props}
    />
  );
}
