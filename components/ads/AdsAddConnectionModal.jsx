"use client";

import { useState } from "react";
import { JacoButton, JacoModal, JacoTextInput } from "@/design-system/shared/ui";
import { Stack } from "@mui/material";

export default function AdsAddConnectionModal({
  api_laravel,
  isOpened,
  onClose,
  onSuccess,
  showAlert,
}) {
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    provider: "yandex_direct",
    name: "",
    title: "",
  });

  const setField = (k, v) => setForm((s) => ({ ...s, [k]: v }));

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const res = await api_laravel("create", form);
      if (!res?.st) throw new Error(res?.message || "Ошибка создания");

      onClose();
      await onSuccess?.();
    } catch (e) {
      showAlert?.(e?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  return (
    <JacoModal
      open={isOpened}
      onClose={onClose}
      mobileCloseLabel="Закрыть"
      maxWidth="sm"
      title="Добавление Апи"
      actions={
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: "flex-end" }}
        >
          <JacoButton
            tone="secondary"
            onClick={onClose}
            disabled={loading}
          >
            Отмена
          </JacoButton>
          <JacoButton
            tone="primary"
            onClick={handleSubmit}
            disabled={loading || !form.provider}
          >
            Добавить
          </JacoButton>
        </Stack>
      }
    >
      <Stack
        spacing={2}
        sx={{
          mt: 1,
        }}
      >
        <JacoTextInput
          label="Провайдер"
          value={form.provider}
          onChange={(e) => setField("provider", e.target.value)}
          disabled
        />
        <JacoTextInput
          label="Логин"
          value={form.name}
          onChange={(e) => setField("name", e.target.value)}
        />
        <JacoTextInput
          label="Название (для отображения в интерфейсе)"
          value={form.title}
          onChange={(e) => setField("title", e.target.value)}
        />
      </Stack>
    </JacoModal>
  );
}
