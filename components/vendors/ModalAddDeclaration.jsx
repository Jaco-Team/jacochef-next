"use client";
import JacoPopup from "./JacoPopup";

import { JacoDatePicker, JacoAutocomplete, JacoButton } from "@/design-system/shared/ui";
import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { Stack, Typography } from "@mui/material";
import dayjs from "dayjs";

import useVendorDetailsStore from "./useVendorDetailsStore";
import useVendorDocumentsView from "./useVendorDocumentsView";
import useVendorsStore from "./useVendorsStore";

export default function ModalAddDeclaration({ open, onClose, onSubmit }) {
  const { docModalExpiresAt, docModalFile, docModalItemId, vendorItems, vendorItemsOptions } =
    useVendorDocumentsView();
  const isLoading = useVendorsStore((state) => state.isLoading);
  const { setDocModalExpiresAt, setDocModalFile, setDocModalItemId } = useVendorDetailsStore(
    useShallow((state) => ({
      setDocModalExpiresAt: state.setDocModalExpiresAt,
      setDocModalFile: state.setDocModalFile,
      setDocModalItemId: state.setDocModalItemId,
    })),
  );

  const selectedVendorItem = useMemo(
    () => vendorItemsOptions.find((item) => String(item.id) === String(docModalItemId)) || null,
    [docModalItemId, vendorItemsOptions],
  );

  const submitDisabled =
    !docModalItemId || !docModalFile || (Boolean(docModalFile) && !docModalExpiresAt) || isLoading;

  return (
    <JacoPopup
      open={open}
      onClose={onClose}
      title="Добавить декларацию"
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
          label="Товар поставщика"
          data={vendorItemsOptions}
          value={selectedVendorItem}
          func={(_, value) => setDocModalItemId(value?.id || "")}
          disabled={isLoading || !vendorItems.length}
        />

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
                setDocModalFile(file || null);
                if (!file) {
                  setDocModalExpiresAt(null);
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
            {docModalFile ? docModalFile.name : "Файл не выбран"}
          </Typography>
        </Stack>

        {docModalFile ? (
          <JacoDatePicker
            size="small"
            label="Действует до"
            required
            minDate={dayjs().add(1, "week")}
            value={docModalExpiresAt}
            func={(value) => setDocModalExpiresAt(value || null)}
          />
        ) : null}
      </Stack>
    </JacoPopup>
  );
}
