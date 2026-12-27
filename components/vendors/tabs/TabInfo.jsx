"use client";
import { JacoCheckbox } from "@/design-system/shared/ui";

import { Card, CardContent, FormControlLabel, FormGroup, Stack, Typography } from "@mui/material";
import useVendorOverviewView from "../useVendorOverviewView";

function FieldCard({ title, rows }) {
  return (
    <Card
      variant="outlined"
      sx={{ borderRadius: 3 }}
    >
      <CardContent>
        <Stack spacing={2}>
          <Stack
            direction="row"
            spacing={2}
            sx={{
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography
              variant="h6"
              sx={{ fontWeight: 800, textTransform: "uppercase" }}
            >
              {title}
            </Typography>
          </Stack>
          {rows.map((row) => (
            <Stack
              key={row.label}
              spacing={0.5}
            >
              <Typography
                variant="body2"
                sx={{
                  color: "text.secondary",
                }}
              >
                {row.label}
              </Typography>
              <Typography sx={{ fontWeight: 600 }}>{row.value || "Не указано"}</Typography>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

function SettingRow({ checked, disabled, label, onChange }) {
  return (
    <FormControlLabel
      sx={{ mx: 0, my: 0.5, gap: 1 }}
      control={
        <JacoCheckbox
          checked={checked}
          disabled={disabled}
          onChange={onChange}
        />
      }
      label={<Typography sx={{ fontWeight: 600 }}>{label}</Typography>}
    />
  );
}

function SettingValueRow({ checked, label }) {
  return (
    <Stack spacing={0.5}>
      <Typography
        variant="body2"
        sx={{
          color: "text.secondary",
        }}
      >
        {label}
      </Typography>
      <Typography sx={{ fontWeight: 600 }}>{checked ? "Да" : "Нет"}</Typography>
    </Stack>
  );
}

export default function TabInfo({
  canEdit,
  onToggleVendorField,
  onToggleVendorActive,
  withConfirm,
}) {
  const { overviewCardsMap, vendor } = useVendorOverviewView();

  if (!vendor) {
    return null;
  }

  return (
    <Stack spacing={2}>
      <FieldCard
        title="Основное"
        rows={overviewCardsMap.main?.rows || []}
      />

      <Card
        variant="outlined"
        sx={{ borderRadius: 3 }}
      >
        <CardContent>
          <Stack spacing={2}>
            <Typography
              variant="h6"
              sx={{ fontWeight: 800, textTransform: "uppercase" }}
            >
              Настройки
            </Typography>
            {canEdit ? (
              <FormGroup sx={{ gap: 0.5 }}>
                <SettingRow
                  checked={Boolean(Number(vendor.is_show))}
                  disabled={!canEdit}
                  onChange={withConfirm(onToggleVendorActive, {
                    title: "Требуется подтверждение",
                    message: "Изменить активность поставщика?",
                    cancelLabel: "Отмена",
                    confirmLabel: "ОК",
                    tone: "success",
                    confirmTone: "primary",
                  })}
                  label="Активность"
                />
                <SettingRow
                  checked={Boolean(Number(vendor.bill_ex))}
                  disabled={!canEdit}
                  onChange={withConfirm(() => onToggleVendorField("bill_ex"), {
                    title: "Требуется подтверждение",
                    message: "Изменить работу по счетам?",
                    cancelLabel: "Отмена",
                    confirmLabel: "ОК",
                    tone: "success",
                    confirmTone: "primary",
                  })}
                  label="Работа по счетам"
                />
                <SettingRow
                  checked={Boolean(Number(vendor.need_img_bill_ex))}
                  disabled={!canEdit}
                  onChange={withConfirm(() => onToggleVendorField("need_img_bill_ex"), {
                    title: "Требуется подтверждение",
                    message: "Изменить необходимость картинки накладной?",
                    cancelLabel: "Отмена",
                    confirmLabel: "ОК",
                    tone: "success",
                    confirmTone: "primary",
                  })}
                  label="Необходима картинка накладной"
                />
                <SettingRow
                  checked={Boolean(Number(vendor.is_priority))}
                  disabled={!canEdit}
                  onChange={withConfirm(() => onToggleVendorField("is_priority"), {
                    title: "Требуется подтверждение",
                    message: "Изменить приоритетность поставщика?",
                    cancelLabel: "Отмена",
                    confirmLabel: "ОК",
                    tone: "success",
                    confirmTone: "primary",
                  })}
                  label="Приоритетный поставщик"
                />
              </FormGroup>
            ) : (
              <Stack spacing={1.5}>
                <SettingValueRow
                  checked={Boolean(Number(vendor.is_show))}
                  label="Активность"
                />
                <SettingValueRow
                  checked={Boolean(Number(vendor.bill_ex))}
                  label="Работа по счетам"
                />
                <SettingValueRow
                  checked={Boolean(Number(vendor.need_img_bill_ex))}
                  label="Необходима картинка накладной"
                />
                <SettingValueRow
                  checked={Boolean(Number(vendor.is_priority))}
                  label="Приоритетный поставщик"
                />
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>

      <FieldCard
        title="Реквизиты"
        rows={overviewCardsMap.requisites?.rows || []}
      />
    </Stack>
  );
}
