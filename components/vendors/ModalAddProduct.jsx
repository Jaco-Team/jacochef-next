"use client";
import JacoPopup from "./JacoPopup";

import { JacoDatePicker, JacoAutocomplete, JacoButton } from "@/design-system/shared/ui";
import { useMemo } from "react";
import { Divider, Stack, Typography } from "@mui/material";
import dayjs from "dayjs";

export default function ModalAddProduct({
  open,
  onClose,
  onSubmit,
  isLoading,
  itemsSelectData,
  selectedCatalogItemId,
  setSelectedCatalogItemId,
  vendorItemIds,
  canUpload = false,
  declarationFile,
  declarationExpiresAt,
  onDeclarationFileChange,
  onDeclarationExpiresAtChange,
}) {
  const selectedCatalogItem = useMemo(
    () => itemsSelectData.find((item) => String(item.id) === String(selectedCatalogItemId)) || null,
    [itemsSelectData, selectedCatalogItemId],
  );

  const hasIncompleteDeclaration = Boolean(declarationFile) !== Boolean(declarationExpiresAt);

  const submitDisabled =
    isLoading ||
    !selectedCatalogItemId ||
    vendorItemIds.has(Number(selectedCatalogItemId)) ||
    hasIncompleteDeclaration;

  return (
    <JacoPopup
      open={open}
      onClose={onClose}
      title="Добавить продукт"
      maxWidth="sm"
      actions={
        <>
          <JacoButton
            tone="secondary"
            onClick={onClose}
            disabled={isLoading}
          >
            Отмена
          </JacoButton>
          <JacoButton
            tone="primary"
            variant="contained"
            onClick={onSubmit}
            disabled={submitDisabled}
          >
            Добавить
          </JacoButton>
        </>
      }
    >
      <Stack spacing={2}>
        <JacoAutocomplete
          filterSelectedOptions
          disableCloseOnSelect={false}
          getOptionLabel={(option) => option?.name || ""}
          isOptionEqualToValue={(option, selected) =>
            parseInt(option?.id) === parseInt(selected?.id)
          }
          multiple={false}
          label="Продукт"
          data={itemsSelectData}
          value={selectedCatalogItem}
          func={(_, value) => setSelectedCatalogItemId(value?.id || "")}
          disabled={isLoading || !itemsSelectData.length}
        />
        {!isLoading && !itemsSelectData.length ? (
          <Typography
            variant="body2"
            sx={{
              color: "text.secondary",
            }}
          >
            Нет доступных товаров для добавления.
          </Typography>
        ) : null}
        {isLoading && !itemsSelectData.length ? (
          <Typography
            variant="body2"
            sx={{
              color: "text.secondary",
            }}
          >
            Загрузка товаров...
          </Typography>
        ) : null}

        {canUpload && selectedCatalogItemId ? (
          <>
            <Divider />
            <Typography
              variant="subtitle2"
              sx={{ fontWeight: 700 }}
            >
              Декларация
            </Typography>
            <Stack spacing={1}>
              <JacoButton
                tone="secondary"
                variant="outlined"
                component="label"
                disabled={isLoading}
                sx={{ alignSelf: "flex-start" }}
              >
                Выбрать файл
                <input
                  hidden
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    onDeclarationFileChange(file || null);
                    if (!file) {
                      onDeclarationExpiresAtChange(null);
                    }
                  }}
                />
              </JacoButton>
              <Typography
                variant="body2"
                sx={{
                  color: "text.secondary",
                }}
              >
                {declarationFile ? declarationFile.name : "Файл не выбран (необязательно)"}
              </Typography>
            </Stack>

            {declarationFile ? (
              <JacoDatePicker
                size="small"
                label="Действует до"
                required
                minDate={dayjs().add(1, "week")}
                value={declarationExpiresAt}
                func={(value) => onDeclarationExpiresAtChange(value || null)}
              />
            ) : null}
          </>
        ) : null}
      </Stack>
    </JacoPopup>
  );
}
