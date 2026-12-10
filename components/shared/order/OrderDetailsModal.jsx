"use client";

import {
  ErrorOutlineOutlined as ErrorOutline,
  ExpandMore,
  LocalOfferOutlined,
  ReceiptLongOutlined,
} from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Chip,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { memo, useId } from "react";

import {
  JacoAlert,
  JacoButton,
  JacoResponsiveModalShell,
  JacoSurface,
} from "@/design-system/shared/ui";
import { formatRUR } from "@/src/helpers/utils/i18n";

function OrderDetailField({ label, value, fullWidth = false }) {
  if (value === null || value === undefined || value === "") return null;

  return (
    <Box sx={fullWidth ? { gridColumn: "1 / -1" } : undefined}>
      <Typography
        variant="caption"
        color="text.secondary"
      >
        {label}
      </Typography>
      <Typography
        variant="body2"
        fontWeight={500}
      >
        {value}
      </Typography>
    </Box>
  );
}

function orderAmount(value) {
  return formatRUR(value, false);
}

const OrderDetailsModal = ({
  open,
  onClose,
  order: orderObj,
  hideDeliveryDetails = false,
  errorContent,
  contextContent,
  orderNumber,
  collapseOrderItems = false,
  loading = false,
  error = "",
  onRetry,
  hideIntercom = false,
  hideCustomerDetails = false,
  showOrderType = false,
}) => {
  const itemsId = useId();
  if (!orderObj) return null;

  const order = orderObj.order ?? {};
  const orderItems = Array.isArray(orderObj.order_items) ? orderObj.order_items : [];
  const errOrder = orderObj.err_order ?? null;
  const isDelivery = Number.parseInt(order.type_order_, 10) === 1;
  const isPreorder = Number.parseInt(order.is_preorder, 10) === 1;
  const showIntercom = !hideIntercom && !hideDeliveryDetails && isDelivery;
  const orderType = hideDeliveryDetails
    ? showOrderType
      ? order.type_order || ""
      : ""
    : [order.type_order, order.type_order_addr_new].filter(Boolean).join(" · ");
  const promisedTime =
    !hideDeliveryDetails && !isPreorder
      ? [
          order.time_to_client,
          String(order.time ?? "").trim() ? `${order.text_time ?? ""}${order.time}` : "",
        ]
          .map((value) => String(value ?? "").trim())
          .filter(Boolean)
          .join(" / ")
      : "";

  const itemsTable = (
    <TableContainer>
      <Table
        size="small"
        aria-label="Состав заказа"
      >
        <TableHead>
          <TableRow>
            <TableCell>Позиция</TableCell>
            <TableCell align="right">Количество</TableCell>
            <TableCell align="right">Сумма</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {orderItems.map((item, index) => (
            <TableRow
              key={`${item.id || item.name || "item"}-${index}`}
              hover
            >
              <TableCell>{item.name || "—"}</TableCell>
              <TableCell align="right">{item.count ? `${item.count} шт.` : "—"}</TableCell>
              <TableCell align="right">
                {item.price !== null && item.price !== undefined ? orderAmount(item.price) : "—"}
              </TableCell>
            </TableRow>
          ))}
          {orderItems.length === 0 ? (
            <TableRow>
              <TableCell colSpan={3}>
                <Typography
                  variant="body2"
                  color="text.secondary"
                >
                  Позиции заказа не найдены.
                </Typography>
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell
              colSpan={2}
              sx={{ fontWeight: 700 }}
            >
              Итого
            </TableCell>
            <TableCell
              align="right"
              sx={{ fontWeight: 700 }}
            >
              {orderAmount(order.sum_order)}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </TableContainer>
  );

  return (
    <JacoResponsiveModalShell
      open={open}
      onClose={onClose}
      title={`Заказ №${orderNumber || order.order_id || "—"}`}
      maxWidth="md"
      contentSx={{ px: { xs: 2, sm: 3 }, pt: { xs: 2, sm: 2.5 }, pb: { xs: 2.5, sm: 3 } }}
      mobileContentSx={{ px: 2, pt: 2, pb: 2.5 }}
    >
      <Stack
        spacing={2}
        useFlexGap={collapseOrderItems}
      >
        {contextContent || null}
        {errorContent || null}
        {loading ? (
          <Stack
            role="status"
            aria-label="Загрузка заказа"
            direction="row"
            spacing={1.5}
            sx={{ alignItems: "center" }}
          >
            <CircularProgress size={22} />
            <Typography
              component="div"
              variant="body2"
            >
              Загрузка заказа…
            </Typography>
          </Stack>
        ) : null}
        {error ? (
          <Stack spacing={1}>
            <JacoAlert severity="error">{error}</JacoAlert>
            {onRetry ? (
              <JacoButton
                tone="secondary"
                onClick={onRetry}
                sx={{ alignSelf: "flex-start" }}
              >
                Повторить
              </JacoButton>
            ) : null}
          </Stack>
        ) : null}
        {!loading && !error ? (
          <>
            <JacoSurface
              variant="outlined"
              sx={{ p: { xs: 1.5, sm: 2 } }}
            >
              <Stack spacing={1.5}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1}
                  sx={{
                    justifyContent: orderType ? "space-between" : "flex-end",
                    alignItems: { sm: "center" },
                  }}
                >
                  {orderType ? (
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: "center", minWidth: 0 }}
                    >
                      <ReceiptLongOutlined
                        color="action"
                        fontSize="small"
                      />
                      <Typography
                        variant="body2"
                        fontWeight={700}
                      >
                        {orderType}
                      </Typography>
                    </Stack>
                  ) : null}
                  {order.sum_order !== null && order.sum_order !== undefined ? (
                    <Typography
                      variant="subtitle1"
                      fontWeight={700}
                    >
                      {orderAmount(order.sum_order)}
                    </Typography>
                  ) : null}
                </Stack>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
                    gap: 1.5,
                  }}
                >
                  <OrderDetailField
                    label={order.time_order_name || "Время заказа"}
                    value={order.time_order}
                  />
                  <OrderDetailField
                    label="Обещали"
                    value={promisedTime}
                  />
                  {!hideDeliveryDetails && order.number?.length > 1 ? (
                    <OrderDetailField
                      label="Телефон"
                      value={order.number}
                    />
                  ) : null}
                  {!hideCustomerDetails ? (
                    <OrderDetailField
                      label="Сдача"
                      value={
                        order.sdacha != null && Number.parseInt(order.sdacha, 10) !== 0
                          ? order.sdacha
                          : null
                      }
                    />
                  ) : null}
                  {!hideCustomerDetails ? (
                    <OrderDetailField
                      fullWidth
                      label="Комментарий клиента"
                      value={order.comment}
                    />
                  ) : null}
                </Box>
                {showIntercom ? (
                  <Chip
                    size="small"
                    color={Number.parseInt(order.fake_dom, 10) === 0 ? "error" : "success"}
                    variant="outlined"
                    label={
                      Number.parseInt(order.fake_dom, 10) === 0
                        ? "Домофон не работает"
                        : "Домофон работает"
                    }
                    sx={{ alignSelf: "flex-start" }}
                  />
                ) : null}
                {order.delete_reason?.length > 0 ? (
                  <Box sx={{ borderLeft: 3, borderColor: "error.main", pl: 1.25 }}>
                    <Typography
                      variant="body2"
                      fontWeight={700}
                      color="error.main"
                    >
                      Заказ удалён {order.date_time_delete || ""}
                    </Typography>
                    <Typography variant="body2">{order.delete_reason}</Typography>
                  </Box>
                ) : null}
                {!hideCustomerDetails && order.check_pos_drive ? (
                  <Box sx={{ borderLeft: 3, borderColor: "warning.main", pl: 1.25 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                    >
                      Довоз оформлен
                    </Typography>
                    {order.check_pos_drive.comment ? (
                      <Typography variant="body2">{order.check_pos_drive.comment}</Typography>
                    ) : null}
                  </Box>
                ) : null}
              </Stack>
            </JacoSurface>

            {!hideCustomerDetails && order.promo_name ? (
              <JacoSurface
                variant="outlined"
                sx={{ p: 1.5 }}
              >
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "flex-start" }}
                >
                  <LocalOfferOutlined
                    color="success"
                    fontSize="small"
                    sx={{ mt: 0.25 }}
                  />
                  <Box>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                    >
                      Промокод
                    </Typography>
                    <Typography
                      variant="body2"
                      fontWeight={700}
                    >
                      {order.promo_name}
                    </Typography>
                    {order.promo_text ? (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 0.25 }}
                      >
                        {order.promo_text}
                      </Typography>
                    ) : null}
                  </Box>
                </Stack>
              </JacoSurface>
            ) : null}

            {collapseOrderItems ? (
              <Accordion
                key={`${order.order_id}:${open}`}
                disableGutters
                elevation={0}
                slotProps={{ transition: { unmountOnExit: true } }}
                sx={{
                  border: 1,
                  borderColor: "divider",
                  borderRadius: "12px !important",
                  overflow: "hidden",
                  "&:before": { display: "none" },
                }}
              >
                <AccordionSummary
                  id={`${itemsId}-summary`}
                  aria-controls={`${itemsId}-content`}
                  expandIcon={<ExpandMore />}
                >
                  <Typography
                    component="div"
                    variant="subtitle1"
                    fontWeight={700}
                    sx={{ minWidth: 0, overflowWrap: "anywhere" }}
                  >
                    Состав заказа
                  </Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ p: 0, borderTop: 1, borderColor: "divider" }}>
                  {itemsTable}
                </AccordionDetails>
              </Accordion>
            ) : (
              <Box>
                <Typography
                  variant="subtitle1"
                  fontWeight={700}
                  sx={{ mb: 1 }}
                >
                  Состав заказа
                </Typography>
                <JacoSurface
                  variant="outlined"
                  sx={{ overflow: "hidden" }}
                >
                  {itemsTable}
                </JacoSurface>
              </Box>
            )}

            {!errorContent && errOrder ? (
              <Accordion
                disableGutters
                elevation={0}
                sx={{
                  border: 1,
                  borderColor: "error.light",
                  borderRadius: "12px !important",
                  overflow: "hidden",
                  "&:before": { display: "none" },
                }}
              >
                <AccordionSummary expandIcon={<ExpandMore />}>
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: "center" }}
                  >
                    <ErrorOutline
                      color="error"
                      fontSize="small"
                    />
                    <Typography
                      variant="subtitle2"
                      fontWeight={700}
                    >
                      История ошибки заказа
                    </Typography>
                  </Stack>
                </AccordionSummary>
                <AccordionDetails sx={{ pt: 0 }}>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
                      gap: 1.5,
                    }}
                  >
                    <OrderDetailField
                      label="Дата"
                      value={errOrder.date_time_desc}
                    />
                    <OrderDetailField
                      label="Проблема"
                      value={errOrder.order_desc}
                    />
                    <OrderDetailField
                      label="Решение"
                      value={errOrder.text_win}
                    />
                  </Box>
                </AccordionDetails>
              </Accordion>
            ) : null}
          </>
        ) : null}
      </Stack>
    </JacoResponsiveModalShell>
  );
};

export default memo(OrderDetailsModal);
