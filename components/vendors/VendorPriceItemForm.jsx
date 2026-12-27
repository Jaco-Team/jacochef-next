"use client";

import { JacoTextInput, JacoSelect, JacoButton } from "@/design-system/shared/ui";
import { Box, Grid, Stack, Typography } from "@mui/material";

import { formatUnitPriceLabel } from "./vendorItemPriceUtils";

export default function VendorPriceItemForm({
  canEdit,
  cityLabel,
  hideTitle = false,
  hideActions = false,
  draft,
  onCancel,
  onSave,
  onDraftChange,
  isLoading,
}) {
  if (!draft) {
    return null;
  }

  return (
    <Box
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2,
        bgcolor: "background.paper",
        p: 2,
      }}
    >
      {hideTitle ? null : (
        <Typography
          variant="subtitle1"
          sx={{ fontWeight: 700, mb: 2 }}
        >
          Редактирование цены {cityLabel ? ` · ${cityLabel}` : ""}
        </Typography>
      )}
      <Grid
        container
        spacing={2}
        sx={{
          alignItems: "flex-end",
        }}
      >
        <Grid size={{ xs: 12, md: 4 }}>
          <JacoTextInput
            label="Цена за упаковку, ₽"
            value={draft.full_price}
            func={onDraftChange("full_price")}
            disabled={!canEdit || isLoading}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <JacoSelect
            label="Объём упаковки, шт"
            data={draft.pqs || []}
            value={draft.rec_pq == 0 || draft.rec_pq === "0" ? "" : draft.rec_pq}
            func={onDraftChange("rec_pq")}
            is_none={false}
            disabled={!canEdit || isLoading}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Stack spacing={0.5}>
            <Typography
              variant="caption"
              sx={{
                color: "text.secondary",
              }}
            >
              Цена за 1 ед.
            </Typography>
            <Typography sx={{ fontWeight: 600 }}>{formatUnitPriceLabel(draft)}</Typography>
          </Stack>
        </Grid>
      </Grid>
      {canEdit && !hideActions ? (
        <Stack
          direction={{ xs: "column-reverse", sm: "row" }}
          spacing={1}
          sx={{
            justifyContent: "flex-end",
            mt: 2,
          }}
        >
          <JacoButton
            tone="secondary"
            onClick={onCancel}
            disabled={isLoading}
            fullWidth
            sx={{ width: { sm: "auto" } }}
          >
            Отмена
          </JacoButton>
          <JacoButton
            tone="primary"
            variant="contained"
            onClick={onSave}
            disabled={isLoading}
            fullWidth
            sx={{ width: { sm: "auto" } }}
          >
            Сохранить
          </JacoButton>
        </Stack>
      ) : null}
    </Box>
  );
}
