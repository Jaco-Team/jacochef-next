import CompetitorPriceHistory from "./CompetitorPriceHistory";
import CompetitorItemComparison from "./CompetitorItemComparison";
import { JacoIconButton, JacoModal } from "@/design-system/shared/ui";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography } from "@mui/material";
import { decisionLabel, portionLabel } from "./priceMatchLabels";

export default function PriceComparisonDialog({
  selectedRow,
  setSelectedRow,
  setHistoryOffer,
  canMatch,
  api,
  cityId,
  snapshotDate,
  onError,
  setRefreshKey,
  reviewBusy,
  review,
  historyOffer,
}) {
  return (
    <JacoModal
      open={Boolean(selectedRow)}
      onClose={() => {
        setSelectedRow(null);
        setHistoryOffer(null);
      }}
      title={selectedRow?.item.name || "Предложения конкурентов"}
      maxWidth="md"
    >
      {selectedRow && (
        <CompetitorItemComparison
          canMatch={canMatch}
          api={api}
          cityId={cityId}
          row={selectedRow}
          snapshotDate={snapshotDate}
          onError={onError}
          onChanged={() => setRefreshKey((key) => key + 1)}
          onHistory={setHistoryOffer}
        />
      )}
      {selectedRow?.review_candidates?.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <Typography variant="subtitle1">Предложения для проверки</Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mb: 1 }}
          >
            Эти товары предложены для сопоставления. Они не участвуют в расчёте цен до
            подтверждения.
          </Typography>
          <TableContainer>
            <Table
              size="small"
              aria-label="Неподтверждённые предложения конкурентов"
            >
              <TableHead>
                <TableRow>
                  <TableCell>Конкурент</TableCell>
                  <TableCell>Товар конкурента</TableCell>
                  <TableCell>Вес</TableCell>
                  <TableCell align="right">Цена, ₽</TableCell>
                  <TableCell>Дата снимка</TableCell>
                  <TableCell>Проверка</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {selectedRow.review_candidates.map((candidate) => (
                  <TableRow key={candidate.proposal_id}>
                    <TableCell>{candidate.source || "—"}</TableCell>
                    <TableCell>
                      <Tooltip
                        describeChild
                        title={
                          <Box>
                            <Typography variant="body2">
                              Состав: {candidate.composition || "не указан"}
                            </Typography>
                            <Typography variant="body2">
                              {decisionLabel(candidate.decision)}.
                              {candidate.reason ? ` ${candidate.reason}` : ""}
                            </Typography>
                          </Box>
                        }
                      >
                        <Box
                          component="span"
                          tabIndex={0}
                          sx={{ cursor: "help" }}
                        >
                          {candidate.name || "—"}
                        </Box>
                      </Tooltip>
                      {!candidate.is_current && (
                        <Typography
                          variant="body2"
                          color="warning.main"
                        >
                          Данные устарели или недоступны.
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{portionLabel(candidate)}</TableCell>
                    <TableCell align="right">{candidate.price ?? "—"}</TableCell>
                    <TableCell>{candidate.snapshot_date || "—"}</TableCell>
                    <TableCell>
                      <Box sx={{ display: "flex", gap: 1, flexWrap: "nowrap" }}>
                        <Tooltip title="Добавить в сравнение">
                          <span>
                            <JacoIconButton
                              aria-label={`Добавить в сравнение: ${candidate.name || "товар"}`}
                              disabled={!canMatch || reviewBusy || !candidate.is_current}
                              onClick={() => review(candidate.proposal_id, "confirm")}
                              sx={{
                                color: "success.main",
                                "&.Mui-disabled": { color: "action.disabled" },
                              }}
                            >
                              <CheckIcon />
                            </JacoIconButton>
                          </span>
                        </Tooltip>
                        <Tooltip title="Отклонить">
                          <span>
                            <JacoIconButton
                              aria-label={`Отклонить: ${candidate.name || "товар"}`}
                              disabled={!canMatch || reviewBusy}
                              onClick={() => review(candidate.proposal_id, "reject")}
                              sx={{
                                color: "error.main",
                                "&.Mui-disabled": { color: "action.disabled" },
                              }}
                            >
                              <CloseIcon />
                            </JacoIconButton>
                          </span>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
      {historyOffer && (
        <CompetitorPriceHistory
          api={api}
          offer={historyOffer}
        />
      )}
    </JacoModal>
  );
}
