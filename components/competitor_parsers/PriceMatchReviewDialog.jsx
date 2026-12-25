import { JacoButton, JacoModal, JacoStatusChip } from "@/design-system/shared/ui";
import { Box, CircularProgress, Typography } from "@mui/material";

import { decisionLabel, portionLabel } from "./priceMatchLabels";

export default function PriceMatchReviewDialog({
  reviewOpen,
  setReviewOpen,
  reviewItem,
  visibleProposals,
  reviewBusy,
  pageProposals,
  canMatch,
  review,
  currentReviewPage,
  setReviewPage,
  reviewPageCount,
}) {
  return (
    <JacoModal
      open={reviewOpen}
      onClose={() => setReviewOpen(false)}
      title={reviewItem ? `Сопоставления: ${reviewItem.name}` : "Проверка сопоставлений"}
      maxWidth="lg"
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          gap: 1.5,
          flexWrap: "wrap",
          mb: 2,
        }}
      >
        <JacoStatusChip
          label={`Ожидают решения: ${visibleProposals.length}`}
          tone="warning"
          variant="soft"
        />
      </Box>
      {reviewBusy ? (
        <CircularProgress aria-label="Обновление очереди сопоставлений" />
      ) : visibleProposals.length === 0 ? (
        <Typography>
          {reviewItem
            ? "Для этого товара нет предложений для проверки."
            : "Нет предложений для проверки"}
        </Typography>
      ) : (
        pageProposals.map((proposal) => (
          <Box
            key={proposal.id}
            sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 2, mb: 2 }}
          >
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 2,
                mb: 1.5,
              }}
            >
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  JACO
                </Typography>
                <Typography fontWeight={600}>
                  {proposal.jaco_item?.name || "Товар недоступен"}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                >
                  {proposal.jaco_item?.category || "—"} · Вес: {portionLabel(proposal.jaco_item, proposal.comparison_eligibility?.jaco_portion)}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ mt: 1 }}
                >
                  {proposal.jaco_item?.composition || "Состав не указан"}
                </Typography>
                <Typography
                  fontWeight={600}
                  sx={{ mt: 1 }}
                >
                  {proposal.jaco_price != null ? `${proposal.jaco_price} ₽` : "Цена не указана"}
                </Typography>
              </Box>
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  {proposal.source_name} · {proposal.snapshot_date}
                </Typography>
                <Typography fontWeight={600}>
                  {proposal.competitor_item?.dish_name || "Снимок недоступен"}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                >
                  {proposal.competitor_item?.category || "—"} · Вес:{" "}
                  {portionLabel(proposal.competitor_item, proposal.comparison_eligibility?.competitor_portion)}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ mt: 1 }}
                >
                  {proposal.competitor_item?.composition || "Состав не указан"}
                </Typography>
                <Typography
                  fontWeight={600}
                  sx={{ mt: 1 }}
                >
                  {proposal.competitor_item?.price != null
                    ? `${proposal.competitor_item.price} ${proposal.competitor_item.currency === "RUB" ? "₽" : proposal.competitor_item.currency || ""}`
                    : "Цена не указана"}
                </Typography>
              </Box>
            </Box>
            <JacoStatusChip
              label={
                typeof proposal.confidence === "number"
                  ? `Уверенность AI: ${Math.round(proposal.confidence * 100)}%`
                  : "Уверенность не оценена"
              }
              tone="warning"
              variant="soft"
              sx={{ mb: 1 }}
            />
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mb: 1 }}
            >
              {decisionLabel(proposal.decision)}. {proposal.reason}
            </Typography>
            {proposal.comparison_eligibility?.status === "manual" &&
              proposal.comparison_eligibility.reasons?.length > 0 && (
                <Typography
                  variant="body2"
                  sx={{ color: "warning.main", mb: 1 }}
                >
                  Нужна проверка: {proposal.comparison_eligibility.reasons.join(" ")}
                </Typography>
              )}
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
              <JacoButton
                disabled={
                  !canMatch ||
                  reviewBusy ||
                  !proposal.is_current ||
                  !proposal.jaco_item ||
                  !proposal.competitor_item
                }
                onClick={() => review(proposal.id, "confirm")}
              >
                Добавить в сравнение
              </JacoButton>
              <JacoButton
                tone="secondary"
                disabled={!canMatch || reviewBusy}
                onClick={() => review(proposal.id, "reject")}
              >
                Отклонить
              </JacoButton>
            </Box>
          </Box>
        ))
      )}
      {visibleProposals.length > 20 && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
            mt: 2,
          }}
        >
          <JacoButton
            tone="secondary"
            disabled={reviewBusy || currentReviewPage === 0}
            onClick={() => setReviewPage(currentReviewPage - 1)}
          >
            Назад
          </JacoButton>
          <Typography
            variant="body2"
            color="text.secondary"
            aria-live="polite"
            aria-atomic="true"
          >
            {currentReviewPage * 20 + 1}–
            {Math.min((currentReviewPage + 1) * 20, visibleProposals.length)} из{" "}
            {visibleProposals.length}
          </Typography>
          <JacoButton
            tone="secondary"
            disabled={reviewBusy || currentReviewPage >= reviewPageCount - 1}
            onClick={() => setReviewPage(currentReviewPage + 1)}
          >
            Далее
          </JacoButton>
        </Box>
      )}
    </JacoModal>
  );
}
