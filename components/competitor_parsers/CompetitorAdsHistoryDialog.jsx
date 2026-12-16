import { Box, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { JacoAlert, JacoButton, JacoModal } from "@/design-system/shared/ui";
import { PROVIDERS, STATUS, stamp, text } from "./competitorAdsReportOptions";

export default function CompetitorAdsHistoryDialog({
  open, onClose, report, pollStopped, canRun, retryBusy, onRetry,
}) {
  const capabilities = report?.capabilities;
  return (
    <JacoModal
      open={open}
      onClose={onClose}
      title="История сбора рекламы"
      maxWidth="lg"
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
          Попытки и задания за выбранный период, город и запрос. Ошибка или CAPTCHA не означают
          отсутствие рекламы.
        </Typography>
        {pollStopped && (
          <JacoAlert severity="info">
            Автообновление остановлено через 5 минут. Нажмите «Обновить», чтобы проверить
            состояние.
          </JacoAlert>
        )}
        <Typography variant="subtitle2">Очередь и ошибки заданий</Typography>
        <TableContainer sx={{ maxHeight: "30dvh", overflow: "auto" }}>
          <Table
            stickyHeader
            size="small"
            aria-label="Задания сбора рекламы"
          >
            <TableHead>
              <TableRow>
                {[
                  "Поставлено в очередь",
                  "Запрос / город",
                  "Устройство",
                  "Статус",
                  "Диагностика",
                ].map((label) => (
                  <TableCell key={label}>{label}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {(report?.jobs || []).map((job) => (
                <TableRow key={job.id}>
                  <TableCell>{stamp(job.queued_at)}</TableCell>
                  <TableCell>
                    {text(job.query)} / {text(job.region_name)}
                  </TableCell>
                  <TableCell>{text(job.device)}</TableCell>
                  <TableCell>{STATUS[job.status] || text(job.status)}</TableCell>
                  <TableCell>{text(job.error_code)}</TableCell>
                </TableRow>
              ))}
              {report && !report.jobs?.length && (
                <TableRow>
                  <TableCell colSpan={5}>Нет заданий без завершённого сбора.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <Typography variant="subtitle2">Попытки сбора</Typography>
        <TableContainer sx={{ maxHeight: "30dvh", overflow: "auto" }}>
          <Table
            stickyHeader
            size="small"
            aria-label="Попытки сбора рекламы"
          >
            <TableHead>
              <TableRow>
                {[
                  "Дата",
                  "Запрос / город",
                  "Источник / устройство",
                  "Статус",
                  "Объявления",
                  "Диагностика",
                ].map((label) => (
                  <TableCell key={label}>{label}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {(report?.runs || []).map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{stamp(item.collected_at)}</TableCell>
                  <TableCell>
                    {text(item.query)} / {text(item.region_name)}
                    {item.geo_verified !== true && (
                      <Typography
                        variant="caption"
                        display="block"
                      >
                        География не подтверждена
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {PROVIDERS.find((provider) => provider.id === item.provider)?.name ||
                      text(item.provider)}{" "}
                    / {text(item.device)}
                  </TableCell>
                  <TableCell>
                    {STATUS[item.status] || text(item.status)}
                    {item.status === "captcha" &&
                      item.provider === "browser_import" &&
                      capabilities?.browser_collector_available &&
                      canRun && (
                        <Box>
                          <JacoButton
                            compact
                            tone="secondary"
                            disabled={retryBusy}
                            onClick={() => onRetry(item)}
                          >
                            Решить CAPTCHA
                          </JacoButton>
                          <Typography
                            variant="caption"
                            display="block"
                          >
                            Новая попытка для этого запроса
                          </Typography>
                        </Box>
                      )}
                  </TableCell>
                  <TableCell>{text(item.ad_count)}</TableCell>
                  <TableCell>{text(item.error_code)}</TableCell>
                </TableRow>
              ))}
              {report && !report.runs?.length && (
                <TableRow>
                  <TableCell colSpan={6}>
                    Нет сохранённых попыток для выбранных фильтров.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Stack>
    </JacoModal>
  );
}
