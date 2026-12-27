"use client";

import {
  JacoTextInput,
  JacoAutocomplete,
  JacoCheckboxField,
  JacoButton,
} from "@/design-system/shared/ui";
import { Fragment } from "react";
import { Card, CardContent, Divider, Grid, IconButton, Stack, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";

import { createEmptyMail, getPointOptions } from "./vendorFormUtils";

export function VendorMainSection({
  vendor,
  vendorCities,
  allCities,
  onVendorChange,
  onCitiesChange,
}) {
  return (
    <Card
      variant="outlined"
      sx={{ borderRadius: 3 }}
    >
      <CardContent>
        <Stack spacing={3}>
          <Typography
            variant="h6"
            sx={{ fontWeight: 700 }}
          >
            Основное
          </Typography>

          <Grid
            container
            spacing={2}
          >
            <Grid size={{ xs: 12, md: 6 }}>
              <JacoTextInput
                label="Наименование"
                value={vendor.name}
                func={(event) => onVendorChange("name", event.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <JacoTextInput
                label="Мин. сумма заказа"
                value={vendor.min_price}
                isDecimalMask
                func={(event) => onVendorChange("min_price", event.target.value)}
              />
            </Grid>
            <Grid size={12}>
              <JacoTextInput
                label="Описание"
                value={vendor.text}
                func={(event) => onVendorChange("text", event.target.value)}
                multiline
                minRows={3}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <JacoTextInput
                label="ИНН"
                value={vendor.inn}
                func={(event) => onVendorChange("inn", event.target.value)}
                type="number"
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <JacoTextInput
                label="ОГРН"
                value={vendor.ogrn}
                func={(event) => onVendorChange("ogrn", event.target.value)}
                type="number"
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <JacoTextInput
                label="БИК"
                value={vendor.bik}
                func={(event) => onVendorChange("bik", event.target.value)}
                type="number"
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <JacoTextInput
                label="Расчетный счет"
                value={vendor.rc}
                func={(event) => onVendorChange("rc", event.target.value)}
                type="number"
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <JacoTextInput
                label="Телефон"
                value={vendor.phone}
                func={(event) => onVendorChange("phone", event.target.value)}
                type="tel"
              />
            </Grid>
            <Grid size={12}>
              <JacoTextInput
                label="Юридический адрес"
                value={vendor.addr}
                func={(event) => onVendorChange("addr", event.target.value)}
                multiline
                minRows={2}
              />
            </Grid>
            <Grid size={12}>
              <JacoAutocomplete
                filterSelectedOptions
                disableCloseOnSelect={true}
                getOptionLabel={(option) => option?.name || ""}
                isOptionEqualToValue={(option, selected) =>
                  parseInt(option?.id) === parseInt(selected?.id)
                }
                multiple
                label="Локации"
                data={allCities}
                value={vendorCities}
                func={(_, value) => onCitiesChange(value)}
              />
            </Grid>
          </Grid>
        </Stack>
      </CardContent>
    </Card>
  );
}

export function VendorSettingsSection({ mode, vendor, onVendorToggle }) {
  return (
    <Card
      variant="outlined"
      sx={{ borderRadius: 3 }}
    >
      <CardContent>
        <Stack spacing={2}>
          <Typography
            variant="h6"
            sx={{ fontWeight: 700 }}
          >
            Настройки
          </Typography>

          <Grid
            container
            spacing={1}
          >
            {mode === "update" ? (
              <Grid size={{ xs: 12, md: 4 }}>
                <JacoCheckboxField
                  label="Активность"
                  value={Boolean(Number(vendor.is_show))}
                  func={() => onVendorToggle("is_show")}
                />
              </Grid>
            ) : null}
            <Grid size={{ xs: 12, md: 4 }}>
              <JacoCheckboxField
                label="Работа по счетам"
                value={Boolean(Number(vendor.bill_ex))}
                func={() => onVendorToggle("bill_ex")}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <JacoCheckboxField
                label="Необходима картинка накладной"
                value={Boolean(Number(vendor.need_img_bill_ex))}
                func={() => onVendorToggle("need_img_bill_ex")}
              />
            </Grid>
            {mode === "update" ? (
              <Grid size={{ xs: 12, md: 4 }}>
                <JacoCheckboxField
                  label="Приоритетный поставщик"
                  value={Boolean(Number(vendor.is_priority))}
                  func={() => onVendorToggle("is_priority")}
                />
              </Grid>
            ) : null}
          </Grid>
        </Stack>
      </CardContent>
    </Card>
  );
}

export function VendorPointMailsSection({
  mails = [],
  allPoints = [],
  vendorCities = [],
  onMailChange,
  onAddMail,
  onRemoveMail,
}) {
  const pointOptions = getPointOptions(allPoints, vendorCities);

  return (
    <Card
      variant="outlined"
      sx={{ borderRadius: 3 }}
    >
      <CardContent>
        <Stack spacing={2}>
          <Stack
            direction="row"
            sx={{
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography
              variant="h6"
              sx={{ fontWeight: 700 }}
            >
              Контакты по точкам
            </Typography>
            <JacoButton
              tone="secondary"
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={() => onAddMail(createEmptyMail())}
            >
              Добавить email
            </JacoButton>
          </Stack>

          {mails.length === 0 ? (
            <Typography
              sx={{
                color: "text.secondary",
              }}
            >
              Пока нет привязанных email.
            </Typography>
          ) : null}

          {mails.map((mail, index) => (
            <Fragment key={`${mail.point_id?.id ?? "new"}-${index}`}>
              <Grid
                container
                spacing={2}
                sx={{
                  alignItems: "flex-start",
                }}
              >
                <Grid size={{ xs: 12, md: 4 }}>
                  <JacoAutocomplete
                    filterSelectedOptions
                    disableCloseOnSelect={false}
                    getOptionLabel={(option) => option?.name || ""}
                    isOptionEqualToValue={(option, selected) =>
                      parseInt(option?.id) === parseInt(selected?.id)
                    }
                    multiple={false}
                    label="Точка"
                    data={pointOptions}
                    value={mail.point_id}
                    func={(_, value) => onMailChange(index, "point_id", value)}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <JacoTextInput
                    label="Email"
                    value={mail.mail}
                    func={(event) => onMailChange(index, "mail", event.target.value)}
                  />
                </Grid>
                <Grid size={{ xs: 10, md: 3 }}>
                  <JacoTextInput
                    label="Комментарий"
                    value={mail.comment}
                    func={(event) => onMailChange(index, "comment", event.target.value)}
                  />
                </Grid>
                <Grid size={{ xs: 2, md: 1 }}>
                  <IconButton
                    sx={{ mt: 0.5 }}
                    onClick={() => onRemoveMail(index)}
                  >
                    <DeleteOutlineIcon />
                  </IconButton>
                </Grid>
              </Grid>
              {index < mails.length - 1 ? <Divider sx={{ mt: 2 }} /> : null}
            </Fragment>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

export function VendorItemsSection({
  allItems = [],
  selectedItems = [],
  onSelectedItemsChange,
  disabled,
}) {
  return (
    <Card
      variant="outlined"
      sx={{ borderRadius: 3 }}
    >
      <CardContent>
        <Stack spacing={2}>
          <Typography
            variant="h6"
            sx={{ fontWeight: 700 }}
          >
            Товары поставщика
          </Typography>
          <JacoAutocomplete
            filterSelectedOptions
            disableCloseOnSelect={true}
            getOptionLabel={(option) => option?.name || ""}
            isOptionEqualToValue={(option, selected) =>
              parseInt(option?.id) === parseInt(selected?.id)
            }
            multiple
            label="Товары"
            data={allItems}
            value={selectedItems}
            func={(_, value) => onSelectedItemsChange(value)}
            disabled={disabled}
          />
          {!allItems.length ? (
            <Typography
              sx={{
                color: "text.secondary",
              }}
            >
              Для выбора товаров backend должен вернуть `all_items` в bootstrap vendors.
            </Typography>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
