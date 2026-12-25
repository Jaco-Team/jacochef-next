"use client";

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import {
  Box,
  Button,
  CircularProgress,
  DialogActions,
  DialogContent,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { JacoIconButton } from "@/design-system/shared/ui";

import MyModal from "@/ui/MyModal";
import CompetitorRunComparison from "./CompetitorRunComparison";
import { formatValue, getStatusLabel } from "./utils";

export default function CompetitorParserItemsModal({ modal, onClose, onSelectDate, api }) {
  return (
    <MyModal
      open={modal.open}
      onClose={onClose}
      fullWidth
      maxWidth="xl"
      title={
        <Stack spacing={0.5}>
          <Typography variant="h6">{modal.source?.name || "Товары"}</Typography>
          <Typography
            variant="body2"
            sx={{
              color: "text.secondary",
            }}
          >
            {[
              modal.source?.competitor,
              modal.source?.city,
              modal.source?.parser,
              getStatusLabel(modal.run?.status),
              modal.run?.snapshot_date,
            ]
              .filter(Boolean)
              .join(" • ")}
          </Typography>
          <Typography
            variant="body2"
            sx={{
              color: "text.secondary",
            }}
          >
            Товаров: {modal.run?.item_count ?? "—"} | Ошибок: {modal.run?.error_count ?? "—"}
            {modal.previousSnapshotDate && <> | Сравнение с {modal.previousSnapshotDate}</>}
            {!modal.loading && modal.run?.item_count > modal.items.length && (
              <> | Показано: {modal.items.length}</>
            )}
          </Typography>
        </Stack>
      }
    >
      <DialogContent sx={{ pt: 1 }}>
        {modal.open && modal.source?.code && (
          <CompetitorRunComparison
            api={api}
            sourceCode={modal.source.code}
          />
        )}
        {modal.history?.length > 0 && !modal.loading && (
          <Select
            size="small"
            value={modal.run?.id ? `run:${modal.run.id}` : `date:${modal.run?.snapshot_date || ""}`}
            onChange={(event) => {
              const run = modal.history.find(
                (item) =>
                  (item.id ? `run:${item.id}` : `date:${item.snapshot_date}`) ===
                  event.target.value,
              );
              if (run) onSelectDate(run);
            }}
            aria-label="Дата снимка"
            sx={{ mb: 1 }}
          >
            {modal.history.map((run) => (
              <MenuItem
                key={run.id ? `run:${run.id}` : `date:${run.snapshot_date}`}
                value={run.id ? `run:${run.id}` : `date:${run.snapshot_date}`}
              >
                {run.snapshot_date}{" "}
                {run.finished_at ? `· ${String(run.finished_at).slice(11, 16)}` : ""} —{" "}
                {getStatusLabel(run.status)}
              </MenuItem>
            ))}
          </Select>
        )}
        {!modal.loading && modal.run?.coverage === "partial" && (
          <Typography
            variant="body2"
            color="warning.main"
            sx={{ mb: 1 }}
          >
            Каталог частичный: полнота и устойчивые ID не подтверждены. Цены «от» указаны как
            наблюдение, а не точная цена. Снимок исключён из средних.
          </Typography>
        )}
        {!modal.loading && modal.comparisonStatus && (
          <Typography
            variant="body2"
            color={modal.comparisonStatus === "available" ? "text.secondary" : "warning.main"}
            sx={{ mb: 1 }}
          >
            {
              {
                available: "Сравниваются товары с однозначным ID или ссылкой.",
                no_previous: "Сравнение недоступно: предыдущего снимка нет.",
                current_error: "Сравнение недоступно: текущий сбор содержит ошибки.",
                previous_error: "Сравнение недоступно: предыдущий сбор содержит ошибки.",
              }[modal.comparisonStatus]
            }
          </Typography>
        )}
        {!modal.loading &&
          modal.comparisonStatus === "available" &&
          modal.presenceStatus !== "available" && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mb: 1 }}
            >
              Добавления и отсутствие товаров не определяются: идентификаторы источника не
              подтверждены или неоднозначны.
            </Typography>
          )}
        {modal.loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
            <CircularProgress />
          </Box>
        ) : (
          <TableContainer
            sx={{
              overflowX: "auto",
              maxHeight: "55dvh",
            }}
          >
            <Table
              stickyHeader
              size="small"
            >
              <TableHead>
                <TableRow>
                  <TableCell>Блюдо</TableCell>
                  <TableCell>Категория</TableCell>
                  <TableCell>Итоговая цена</TableCell>
                  <TableCell>Цена</TableCell>
                  <TableCell>Цена без скидки</TableCell>
                  <TableCell>Скидка</TableCell>
                  <TableCell>Вес</TableCell>
                  <TableCell>Состав</TableCell>
                  <TableCell>Ссылка</TableCell>
                  <TableCell>Изменения</TableCell>
                </TableRow>
              </TableHead>

              <TableBody>
                {modal.items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10}>
                      <Typography variant="body2">Нет данных</Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  modal.items.map((item) => (
                    <TableRow
                      key={item.id || item.source_item_id}
                      hover
                    >
                      <TableCell>{formatValue(item.dish_name)}</TableCell>
                      <TableCell>{formatValue(item.category)}</TableCell>
                      <TableCell>
                        {item.starting_price
                          ? `от ${item.starting_price} ₽`
                          : formatValue(item.final_price)}
                      </TableCell>
                      <TableCell>{formatValue(item.price)}</TableCell>
                      <TableCell>{formatValue(item.list_price)}</TableCell>
                      <TableCell>{formatValue(item.discount)}</TableCell>
                      <TableCell>{formatValue(item.weight)}</TableCell>
                      <TableCell sx={{ minWidth: 260 }}>{formatValue(item.composition)}</TableCell>
                      <TableCell>
                        {item.product_url ? (
                          <JacoIconButton
                            component="a"
                            href={item.product_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Открыть товар: ${item.dish_name}`}
                          >
                            <OpenInNewIcon fontSize="small" />
                          </JacoIconButton>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell sx={{ minWidth: 220 }}>
                        {item.added_in_snapshot && (
                          <Typography
                            variant="body2"
                            color="success.main"
                          >
                            Появился в снимке
                          </Typography>
                        )}
                        {Object.entries(item.changes || {}).map(([field, change]) => (
                          <Typography
                            key={field}
                            variant="body2"
                          >
                            {{
                              dish_name: "Название",
                              category: "Категория",
                              final_price: "Итоговая цена",
                              price: "Цена",
                              list_price: "Цена без скидки",
                              discount: "Скидка",
                              weight: "Вес",
                              composition: "Состав",
                            }[field] || field}
                            : {change.before || "—"} → {change.after || "—"}
                          </Typography>
                        ))}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {!modal.loading && modal.presenceStatus === "available" && modal.missingCount > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2">
              Отсутствуют в текущем снимке: {modal.missingCount}
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
            >
              Это сравнение снимков; оно не подтверждает окончательное удаление товара.
              {modal.missingCount > modal.missingItems.length &&
                ` Показано: ${modal.missingItems.length}.`}
            </Typography>
            <TableContainer sx={{ maxHeight: 240, mt: 1 }}>
              <Table
                size="small"
                stickyHeader
                aria-label="Отсутствующие товары"
              >
                <TableHead>
                  <TableRow>
                    <TableCell>Товар</TableCell>
                    <TableCell>Категория</TableCell>
                    <TableCell>Цена в предыдущем снимке</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {modal.missingItems.map((item) => (
                    <TableRow key={item.source_item_id}>
                      <TableCell>{formatValue(item.dish_name)}</TableCell>
                      <TableCell>{formatValue(item.category)}</TableCell>
                      <TableCell>
                        {formatValue(item.final_price ?? item.price)} {item.currency || ""}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Закрыть</Button>
      </DialogActions>
    </MyModal>
  );
}
