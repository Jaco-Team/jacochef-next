"use client";

import Link from "next/link";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import {
  Box,
  Button,
  CircularProgress,
  DialogActions,
  DialogContent,
  IconButton,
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

import MyModal from "@/ui/MyModal";
import { formatValue, getStatusLabel } from "./utils";

export default function CompetitorParserItemsModal({ modal, onClose, onSelectDate }) {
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
        {modal.history?.length > 0 && !modal.loading && (
          <Select
            size="small"
            value={modal.run?.snapshot_date || ""}
            onChange={(event) => onSelectDate(event.target.value)}
            aria-label="Дата снимка"
            sx={{ mb: 1 }}
          >
            {modal.history.map((run) => (
              <MenuItem
                key={run.snapshot_date}
                value={run.snapshot_date}
              >
                {run.snapshot_date} — {getStatusLabel(run.status)}
              </MenuItem>
            ))}
          </Select>
        )}
        {!modal.loading && modal.comparisonStatus && (
          <Typography
            variant="body2"
            color={modal.comparisonStatus === "available" ? "text.secondary" : "warning.main"}
            sx={{ mb: 1 }}
          >
            {
              {
                available:
                  "Сравниваются товары с однозначным ID или ссылкой. Добавления и удаления здесь не определяются.",
                no_previous: "Сравнение недоступно: предыдущего снимка нет.",
                current_error: "Сравнение недоступно: текущий сбор содержит ошибки.",
                previous_error: "Сравнение недоступно: предыдущий сбор содержит ошибки.",
              }[modal.comparisonStatus]
            }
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
                      <TableCell>{formatValue(item.final_price)}</TableCell>
                      <TableCell>{formatValue(item.price)}</TableCell>
                      <TableCell>{formatValue(item.list_price)}</TableCell>
                      <TableCell>{formatValue(item.discount)}</TableCell>
                      <TableCell>{formatValue(item.weight)}</TableCell>
                      <TableCell sx={{ minWidth: 260 }}>{formatValue(item.composition)}</TableCell>
                      <TableCell>
                        {item.product_url ? (
                          <IconButton
                            component={Link}
                            href={item.product_url}
                            target="_blank"
                            color="primary"
                            size="small"
                          >
                            <OpenInNewIcon fontSize="small" />
                          </IconButton>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell sx={{ minWidth: 220 }}>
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
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Закрыть</Button>
      </DialogActions>
    </MyModal>
  );
}
