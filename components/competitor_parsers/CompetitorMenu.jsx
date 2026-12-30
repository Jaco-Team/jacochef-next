"use client";

import { useMemo, useState } from "react";
import {
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  JacoAlert,
  JacoAutocomplete,
  JacoButton,
  JacoModal,
  JacoSearchField,
  JacoStatusChip,
  JacoSurface,
  JacoTextAction,
} from "@/design-system/shared/ui";
import { uiColors } from "@/design-system/shared/tokens";

const fields = {
  dish_name: "Название",
  category: "Категория",
  price: "Цена",
  final_price: "Итоговая цена",
  list_price: "Цена без скидки",
  discount: "Скидка",
  weight: "Вес",
  composition: "Состав",
};
const displayValue = (value) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
const changedCellSx = { backgroundColor: uiColors.warningSoft, color: uiColors.textStrong };
const snapshotLabel = (date, id, finishedAt) => {
  const time =
    typeof finishedAt === "string" && finishedAt.length >= 19 ? finishedAt.slice(11, 19) : "";
  return `${date || "—"}${time ? ` ${time} UTC` : ""}${id ? ` · №${id}` : ""}`;
};

function ChangedValue({ changed, children }) {
  return (
    <>
      {children}
      {changed && (
        <Typography
          component="span"
          variant="caption"
          aria-label="Значение изменено"
          sx={{ ml: 0.75, fontWeight: 600, color: "inherit" }}
        >
          изм.
        </Typography>
      )}
    </>
  );
}

function Changes({ item, canCompare, onOpen }) {
  const changes = canCompare ? Object.entries(item.changes || {}) : [];
  if (item.added_in_snapshot)
    return (
      <JacoStatusChip
        tone="success"
        variant="soft"
        label="Добавлен"
      />
    );
  if (!changes.length) return "—";
  const names = changes.map(([field]) => fields[field] || field);
  return (
    <JacoTextAction
      onClick={onOpen}
      aria-label={`Изменения товара ${item.dish_name}: ${names.join(", ")}`}
    >
      {names.slice(0, 2).join(" · ")}
      {names.length > 2 ? ` +${names.length - 2}` : ""}
    </JacoTextAction>
  );
}

function ItemChanges({ item, data, onClose }) {
  return (
    <JacoModal
      open
      onClose={onClose}
      title={`Изменения · ${item.dish_name}`}
      maxWidth="md"
      actions={
        <JacoButton
          tone="secondary"
          onClick={onClose}
        >
          Закрыть
        </JacoButton>
      }
    >
      <Stack spacing={2}>
        <Typography
          variant="body2"
          color="text.secondary"
        >
          {snapshotLabel(
            data.previous_snapshot_date,
            data.previous_run_id,
            data.previous_finished_at,
          )}{" "}
          → {snapshotLabel(data.run?.snapshot_date, data.run?.id, data.run?.finished_at)}
        </Typography>
        <TableContainer sx={{ maxHeight: "50dvh", overflow: "auto" }}>
          <Table
            size="small"
            stickyHeader
            aria-label={`Изменения товара ${item.dish_name}`}
            sx={{ minWidth: 430 }}
          >
            <TableHead>
              <TableRow>
                {["Поле", "Было", "Стало"].map((label) => (
                  <TableCell key={label}>{label}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {Object.entries(item.changes || {}).map(([field, change]) => (
                <TableRow key={field}>
                  <TableCell sx={{ minWidth: 110 }}>{fields[field] || field}</TableCell>
                  <TableCell sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                    {displayValue(change.before)}
                  </TableCell>
                  <TableCell
                    sx={{ ...changedCellSx, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                  >
                    {displayValue(change.after)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Stack>
    </JacoModal>
  );
}

export default function CompetitorMenu({ data, changesOnly = false }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(null);
  const [selected, setSelected] = useState(null);
  const items = Array.isArray(data?.items) ? data.items : [];
  const canCompare = data?.comparison_status === "available";
  const canComparePresence = data?.presence_status === "available";
  const missingItems =
    changesOnly && canComparePresence && Array.isArray(data.missing_items)
      ? data.missing_items
      : [];
  const categories = useMemo(
    () =>
      [...new Set([...items, ...missingItems].map((item) => item.category).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "ru"),
      ),
    [items, missingItems],
  );
  const query = search.trim().toLocaleLowerCase("ru");
  const visible = items.filter(
    (item) =>
      (!changesOnly ||
        (canComparePresence && item.added_in_snapshot) ||
        (canCompare && Object.keys(item.changes || {}).length > 0)) &&
      (!category || item.category === category) &&
      (!query ||
        String(item.dish_name || "")
          .toLocaleLowerCase("ru")
          .includes(query)),
  );
  const missing = missingItems.filter(
    (item) =>
      (!category || item.category === category) &&
      (!query ||
        String(item.dish_name || "")
          .toLocaleLowerCase("ru")
          .includes(query)),
  );
  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
      >
        <JacoAutocomplete
          label="Категория"
          placeholder="Все категории"
          options={categories}
          value={category}
          onChange={(_, value) => setCategory(value)}
          sx={{ width: { xs: "100%", sm: 280 }, minWidth: 0 }}
        />
        <JacoSearchField
          label="Поиск товара"
          value={search}
          minLength={1}
          debounceMs={350}
          onValueChange={setSearch}
          sx={{ flex: 1, minWidth: 0 }}
        />
      </Stack>
      {data?.run?.item_count > items.length && (
        <Typography
          variant="caption"
          color="text.secondary"
        >
          Показано {items.length} из {data.run.item_count} товаров.
        </Typography>
      )}
      {canCompare && (
        <Typography
          variant="caption"
          color="text.secondary"
        >
          Изменения:{" "}
          {snapshotLabel(
            data.previous_snapshot_date,
            data.previous_run_id,
            data.previous_finished_at,
          )}{" "}
          → {snapshotLabel(data.run?.snapshot_date, data.run?.id, data.run?.finished_at)}
        </Typography>
      )}
      {changesOnly && !canCompare && (
        <JacoAlert severity="info">
          Для этого снимка нет пригодного предыдущего снимка для сравнения.
        </JacoAlert>
      )}
      {(!changesOnly || canCompare) && (
        <JacoSurface>
          <TableContainer sx={{ maxHeight: "45dvh", overflow: "auto" }}>
            <Table
              size="small"
              stickyHeader
              aria-label={changesOnly ? "Изменения меню конкурента" : "Меню конкурента"}
              sx={{ minWidth: 650 }}
            >
              <TableHead>
                <TableRow>
                  {["Товар", "Категория", "Порция", "Цена", "Изменения"].map((label) => (
                    <TableCell key={label}>{label}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.map((item) => {
                  const changed = (field) =>
                    canCompare && Object.prototype.hasOwnProperty.call(item.changes || {}, field);
                  const priceChanged = changed("price") || changed("final_price");
                  return (
                    <TableRow
                      key={item.id}
                      hover
                    >
                      <TableCell
                        sx={{
                          minWidth: 200,
                          maxWidth: 360,
                          ...(changed("dish_name") ? changedCellSx : {}),
                        }}
                      >
                        <Tooltip title={item.composition || "Состав не указан"}>
                          <span>
                            <ChangedValue changed={changed("dish_name")}>
                              {item.dish_name}
                            </ChangedValue>
                          </span>
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={changed("category") ? changedCellSx : undefined}>
                        <ChangedValue changed={changed("category")}>
                          {item.category || "—"}
                        </ChangedValue>
                      </TableCell>
                      <TableCell
                        sx={{ whiteSpace: "nowrap", ...(changed("weight") ? changedCellSx : {}) }}
                      >
                        <ChangedValue changed={changed("weight")}>
                          {item.weight || "—"}
                        </ChangedValue>
                      </TableCell>
                      <TableCell
                        sx={{ whiteSpace: "nowrap", ...(priceChanged ? changedCellSx : {}) }}
                      >
                        <ChangedValue changed={priceChanged}>
                          {item.starting_price
                            ? `от ${item.starting_price}`
                            : item.final_price || item.price || "—"}
                          {item.currency === "RUB"
                            ? " ₽"
                            : item.currency
                              ? ` ${item.currency}`
                              : ""}
                        </ChangedValue>
                      </TableCell>
                      <TableCell>
                        <Changes
                          item={{
                            ...item,
                            added_in_snapshot: canComparePresence && item.added_in_snapshot,
                          }}
                          canCompare={canCompare}
                          onOpen={() => setSelected(item)}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
                {missing.map((item, index) => (
                  <TableRow
                    key={`missing:${item.source_item_id || index}`}
                    hover
                  >
                    <TableCell>{item.dish_name}</TableCell>
                    <TableCell>{item.category || "—"}</TableCell>
                    <TableCell>—</TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {item.final_price || item.price || "—"}
                      {item.currency === "RUB" ? " ₽" : item.currency ? ` ${item.currency}` : ""}
                    </TableCell>
                    <TableCell>
                      <Tooltip title="Товар отсутствует в текущем полном снимке по сравнению с предыдущим">
                        <span>
                          <JacoStatusChip
                            tone="danger"
                            variant="soft"
                            label="Нет в снимке"
                          />
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {visible.length === 0 && missing.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5}>
                      {changesOnly
                        ? "Изменений по выбранным фильтрам не найдено."
                        : "Товары не найдены."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </JacoSurface>
      )}
      {selected && (
        <ItemChanges
          item={selected}
          data={data}
          onClose={() => setSelected(null)}
        />
      )}
    </Stack>
  );
}
