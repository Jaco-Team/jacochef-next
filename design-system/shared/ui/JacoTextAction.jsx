"use client";

import { forwardRef } from "react";
import { ButtonBase } from "@mui/material";
import { uiColors } from "../tokens";

const JacoTextAction = forwardRef(function JacoTextAction(
  { children, disabled = false, sx, ...props },
  ref,
) {
  return (
    <ButtonBase
      {...props}
      ref={ref}
      component="button"
      type="button"
      disabled={disabled}
      disableRipple
      sx={[
        {
          display: "inline",
          maxWidth: "100%",
          p: 0,
          borderRadius: 0,
          font: "inherit",
          fontWeight: 600,
          textAlign: "left",
          color: uiColors.primary,
          backgroundColor: "transparent",
          textDecorationLine: "underline",
          textDecorationStyle: "dotted",
          textUnderlineOffset: "3px",
          overflowWrap: "anywhere",
          "&:hover": {
            color: uiColors.primaryHover,
            backgroundColor: "transparent",
            textDecoration: "none",
          },
          "&:focus-visible": {
            outline: `2px solid ${uiColors.primary}`,
            outlineOffset: "3px",
          },
          "&.Mui-disabled": {
            color: uiColors.textMuted,
            textDecoration: "none",
          },
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {children}
    </ButtonBase>
  );
});

export default JacoTextAction;
