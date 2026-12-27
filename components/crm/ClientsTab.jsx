import { JacoDatePicker, JacoTextInput } from "@/design-system/shared/ui";
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import CityCafeAutocomplete2 from "@/ui/CityCafeAutocomplete2";
import { MyAutoCompleteWithAll, MyAutocomplite, MyCheckBox } from "@/ui/Forms";
import dayjs from "dayjs";
import { Clear, Download, Settings } from "@mui/icons-material";
import { delivery_types, order_types_all } from "@/components/crm/config";
import { formatYMD } from "@/src/helpers/ui/formatDate";
import CrmClientsTable from "@/components/crm/CrmClientsTable";
import React from "react";

const TABLE_COLUMNS_STORAGE_KEY = "crm_clients_table_columns";

export const ClientsTab = ({
  form,
  setField,
  points,
  categories,
  segments,
  all_items,
  list,
  onListChange,
  columns,
  is_load,
  applyRequest,
  exportXLSX,
  exportClients,
  canAccess,
}) => {
  const { clientHistory } = list;
  const allTime = list.mode === "all";
  const hasPeriod = Boolean(form.date_start || form.date_end);

  const defaultColumnKeys = React.useMemo(() => columns.map((column) => column.key), [columns]);
  const [tableSettingsOpen, setTableSettingsOpen] = React.useState(false);
  const [visibleColumnKeys, setVisibleColumnKeys] = React.useState(defaultColumnKeys);

  React.useEffect(() => {
    if (!defaultColumnKeys.length) return;

    const savedColumns = localStorage.getItem(TABLE_COLUMNS_STORAGE_KEY);

    if (!savedColumns) {
      setVisibleColumnKeys(defaultColumnKeys);
      return;
    }

    try {
      const parsedColumns = JSON.parse(savedColumns);
      const availableKeys = new Set(defaultColumnKeys);
      const nextVisibleColumns = parsedColumns.filter((key) => availableKeys.has(key));
      setVisibleColumnKeys(nextVisibleColumns.length ? nextVisibleColumns : defaultColumnKeys);
    } catch {
      setVisibleColumnKeys(defaultColumnKeys);
    }
  }, [defaultColumnKeys]);

  React.useEffect(() => {
    if (visibleColumnKeys.length) {
      localStorage.setItem(TABLE_COLUMNS_STORAGE_KEY, JSON.stringify(visibleColumnKeys));
    }
  }, [visibleColumnKeys]);

  const visibleColumns = React.useMemo(
    () => columns.filter((column) => visibleColumnKeys.includes(column.key)),
    [columns, visibleColumnKeys],
  );

  const toggleColumn = (key) => {
    setVisibleColumnKeys((prev) => {
      if (!prev.includes(key)) {
        return [...prev, key];
      }

      if (prev.length === 1) {
        return prev;
      }

      return prev.filter((columnKey) => columnKey !== key);
    });
  };

  return (
    <>
      <Grid
        container
        spacing={2}
      >
        <Grid size={{ xs: 12, sm: 4 }}>
          <CityCafeAutocomplete2
            label="Кафе"
            points={points}
            value={form.points_history}
            onChange={(v) => setField("points_history", v)}
            withAll
            withAllSelected
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <JacoDatePicker
            label="Дата от"
            customActions={true}
            clearable
            value={form.date_start}
            maxDate={form.date_end ? dayjs(form.date_end) : dayjs()}
            func={(e) => setField("date_start", e)}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <JacoDatePicker
            label="Дата до"
            customActions={true}
            clearable
            value={form.date_end}
            minDate={form.date_start ? dayjs(form.date_start) : null}
            maxDate={dayjs()}
            func={(e) => setField("date_end", e)}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 3 }}>
          <JacoTextInput
            type="number"
            label={hasPeriod ? "Заказов за период, от" : "Заказов за всё время, от"}
            value={form.orders_count}
            func={({ target }) => setField("orders_count", target?.value)}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 3 }}>
          <JacoTextInput
            label="Номер телефона"
            value={form.phone}
            func={({ target }) => setField("phone", target?.value)}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 3 }}>
          <JacoTextInput
            label="E-mail"
            value={form.mail}
            func={({ target }) => setField("mail", target?.value)}
          />
        </Grid>

        <Grid
          size={{ xs: 12, sm: 6 }}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          <JacoTextInput
            type="text"
            className="input_promo"
            label="Промокод содержит"
            value={form.promo}
            func={({ target }) => setField("promo", target?.value)}
            inputAdornment={
              !form.promo ? null : (
                <IconButton>
                  <Clear onClick={() => setField("promo", "")} />
                </IconButton>
              )
            }
            sx={{ width: "50%" }}
          />
          <MyCheckBox
            value={form.promo_dr}
            func={({ target }) => setField("promo_dr", Number(target?.checked) || 0)}
            label="Промик на ДР"
          />
          <MyCheckBox
            value={form.promo_check}
            func={({ target }) => setField("promo_check", Number(target?.checked) || 0)}
            label="Применение промокода"
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 3 }}>
          <JacoTextInput
            type="text"
            label="UTM содержит"
            value={form.order_utm}
            func={({ target }) => setField("order_utm", target?.value)}
            inputAdornment={
              !form.order_utm ? null : (
                <IconButton>
                  <Clear onClick={() => setField("order_utm", "")} />
                </IconButton>
              )
            }
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 3 }}>
          <MyAutoCompleteWithAll
            withAll={true}
            label="Кто оформил"
            multiple={true}
            options={order_types_all}
            value={form.order_types}
            onChange={(e) => setField("order_types", e)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <MyAutocomplite
            label="Пол"
            multiple={false}
            data={[
              { id: 1, name: "Все", type: "all" },
              { id: 2, name: "Мужчина", type: "male" },
              { id: 3, name: "Женщина", type: "female" },
              { id: 4, name: "Не указан", type: "not_specified" },
            ]}
            value={form.gender}
            func={(data, value) => setField("gender", value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <MyAutocomplite
            label="Тип клиента"
            multiple={false}
            data={[
              { id: 1, name: "Все", type: "all" },
              { id: 2, name: "Новый", type: "new" },
              { id: 3, name: "Действующий", type: "current" },
            ]}
            value={form.type_client}
            func={(data, value) => setField("type_client", value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <MyAutocomplite
            label="Сегмент"
            multiple={false}
            data={segments}
            value={form.segment}
            func={(data, value) => setField("segment", value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <MyAutocomplite
            label="Категории в заказе"
            multiple={true}
            data={categories}
            value={form.categories}
            func={(data, value) => setField("categories", value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <JacoTextInput
            type="number"
            label="Дней с последнего заказа"
            value={form.day_last}
            func={({ target }) => setField("day_last", target?.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <JacoTextInput
            type="number"
            label="Дней с первого заказа"
            value={form.day_first}
            func={({ target }) => setField("day_first", target?.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <JacoTextInput
            type="number"
            label="Сумма заказа от"
            value={form.sum_from}
            func={({ target }) => setField("sum_from", target?.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <JacoTextInput
            type="number"
            label="Сумма заказа до"
            value={form.sum_to}
            func={({ target }) => setField("sum_to", target?.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <MyAutoCompleteWithAll
            withAll={true}
            label="Тип доставки"
            multiple={true}
            options={delivery_types}
            value={form.delivery_type}
            onChange={(e) => setField("delivery_type", e)}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <MyAutocomplite
            label="Позиции в заказе"
            multiple={true}
            data={all_items}
            value={form.items}
            func={(_, v) => setField("items", v)}
          />
        </Grid>

        <Grid
          size={{ xs: 12, sm: 2 }}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            justifyContent: { xs: "flex-end", sm: "space-evenly" },
          }}
        >
          <Button
            onClick={() => applyRequest()}
            variant="contained"
          >
            Показать
          </Button>
          {!!columns.length && (
            <Button
              variant="outlined"
              onClick={() => setTableSettingsOpen(true)}
              sx={{ minWidth: 44 }}
            >
              <Settings />
            </Button>
          )}

          {canAccess("download_file") && clientHistory?.length > 0 && (
            <Tooltip
              title={<Typography>{allTime ? "Скачать весь список (CSV в архиве)" : "Скачать таблицу в Excel"}</Typography>}
            >
              <span>
                <Button
                  variant="contained"
                  sx={{ backgroundColor: "#3cb623ff" }}
                  onClick={() =>
                    allTime
                      ? exportClients()
                      : exportXLSX(
                          clientHistory,
                          columns,
                          `client_history_${formatYMD(form.date_start)}-${formatYMD(form.date_end)}.xlsx`,
                        )
                  }
                >
                  <Download />
                </Button>
              </span>
            </Tooltip>
          )}
        </Grid>
      </Grid>
      <Dialog
        open={tableSettingsOpen}
        onClose={() => setTableSettingsOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Настройка вида таблицы</DialogTitle>
        <DialogContent dividers>
          <Stack>
            {columns.map((column) => (
              <FormControlLabel
                key={column.key}
                control={
                  <Checkbox
                    checked={visibleColumnKeys.includes(column.key)}
                    onChange={() => toggleColumn(column.key)}
                  />
                }
                label={column.label}
              />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setVisibleColumnKeys(defaultColumnKeys)}>Сбросить</Button>
          <Button
            variant="contained"
            onClick={() => setTableSettingsOpen(false)}
          >
            Готово
          </Button>
        </DialogActions>
      </Dialog>
      {!!clientHistory.length ? (
        <div>
          <CrmClientsTable
            columns={visibleColumns}
            rows={clientHistory}
            serverSide={allTime}
            total={list.total}
            page={list.page}
            perPage={list.perPage}
            sort={list.sort}
            direction={list.direction}
            onChange={onListChange}
          />
          {allTime && list.dataThrough ? (
            <Typography
              variant="body2"
              sx={{ color: "text.secondary" }}
            >
              Клиенты за всё время, данные на {formatYMD(list.dataThrough)}. Чтобы увидеть заказавших за период или
              отобрать по заказам (промокод, UTM, позиции, сумма), укажите даты.
            </Typography>
          ) : null}
        </div>
      ) : (
        <Typography sx={{ mt: 3, mx: "auto" }}>Нет данных</Typography>
      )}
    </>
  );
};
