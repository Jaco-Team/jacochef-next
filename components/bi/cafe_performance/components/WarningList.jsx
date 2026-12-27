"use client";

import { JacoAlert } from "@/design-system/shared/ui";
import { Stack } from "@mui/material";

export default function WarningList({ warnings = [] }) {
  if (!warnings?.length) return null;

  return (
    <Stack spacing={1.5}>
      {warnings.map((warning, index) => (
        <JacoAlert
          key={`${warning}-${index}`}
          severity="warning"
          variant="outlined"
        >
          {warning}
        </JacoAlert>
      ))}
    </Stack>
  );
}
