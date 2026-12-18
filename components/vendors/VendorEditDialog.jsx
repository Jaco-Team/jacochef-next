"use client";
import JacoPopup from "./JacoPopup";
import { JacoButton } from "@/design-system/shared/ui";

import { Stack } from "@mui/material";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";

export default function VendorEditDialog({
  open,
  onClose,
  onSubmit,
  title,
  children,
  isSubmitting,
  submitLabel = "Сохранить",
  isSubmitDisabled = false,
  maxWidth = "md",
}) {
  return (
    <JacoPopup
      open={open}
      onClose={onClose}
      title={title}
      maxWidth={maxWidth}
      contentSx={{ pb: 2 }}
      actions={
        <>
          <JacoButton
            tone="secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Отмена
          </JacoButton>
          <JacoButton
            tone="primary"
            variant="contained"
            startIcon={<SaveOutlinedIcon />}
            onClick={onSubmit}
            disabled={isSubmitting || isSubmitDisabled}
          >
            {submitLabel}
          </JacoButton>
        </>
      }
    >
      <Stack spacing={3}>{children}</Stack>
    </JacoPopup>
  );
}
