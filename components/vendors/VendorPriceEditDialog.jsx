"use client";
import JacoPopup from "./JacoPopup";
import { JacoButton } from "@/design-system/shared/ui";

import VendorPriceItemForm from "./VendorPriceItemForm";

export default function VendorPriceEditDialog({
  open,
  onClose,
  canEdit,
  cityLabel,
  draft,
  isLoading,
  onCancel,
  onSave,
  onDraftChange,
}) {
  return (
    <JacoPopup
      open={open}
      onClose={onClose}
      title="Редактирование цены"
      maxWidth="md"
      actionsSx={{
        flexDirection: { xs: "column-reverse", sm: "row" },
        gap: 1,
        "& > :not(style) ~ :not(style)": { ml: { xs: 0, sm: 1 } },
      }}
      actions={
        canEdit ? (
          <>
            <JacoButton
              tone="secondary"
              onClick={onCancel}
              disabled={isLoading}
              fullWidth
              sx={{ width: { sm: "auto" }, m: 0 }}
            >
              Отмена
            </JacoButton>
            <JacoButton
              tone="primary"
              variant="contained"
              onClick={onSave}
              disabled={isLoading}
              fullWidth
              sx={{ width: { sm: "auto" }, m: 0 }}
            >
              Сохранить
            </JacoButton>
          </>
        ) : null
      }
    >
      <VendorPriceItemForm
        canEdit={canEdit}
        cityLabel={cityLabel}
        hideTitle
        hideActions
        draft={draft}
        isLoading={isLoading}
        onCancel={onCancel}
        onSave={onSave}
        onDraftChange={onDraftChange}
      />
    </JacoPopup>
  );
}
