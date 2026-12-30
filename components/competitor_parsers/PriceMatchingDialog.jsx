import { JacoAutocomplete, JacoButton, JacoModal, JacoTextInput } from "@/design-system/shared/ui";
import { Box, Typography } from "@mui/material";

export default function PriceMatchingDialog({
  matchingOpen,
  setMatchingOpen,
  coverage,
  sourceSnapshots,
  matchSources,
  setMatchSources,
  setMatchPreview,
  matchBudget,
  setMatchBudget,
  canMatch,
  reviewBusy,
  previewMatching,
  matchPreview,
  startMatching,
  matchNotice,
}) {
  return (
    <JacoModal
      open={matchingOpen}
      onClose={() => setMatchingOpen(false)}
      title="Подбор аналогов"
      maxWidth="md"
    >
      {coverage?.latest_run && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mb: 2 }}
        >
          Последний подбор:{" "}
          {{
            queued: "в очереди",
            running: "выполняется",
            completed: "завершён",
            budget_exhausted: "достигнут лимит запуска",
            failed: "ошибка",
          }[coverage.latest_run.status] || "статус недоступен"}{" "}
          · обработано товаров: {coverage.latest_run.processed_items}
        </Typography>
      )}
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mb: 2 }}
      >
        Точные совпадения и совпадения с уверенностью AI выше 85% попадут в отчёт автоматически.
        Остальные — на проверку.
      </Typography>
      <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", mb: 2 }}>
        <JacoAutocomplete
          multiple
          label="Источники для подбора"
          options={sourceSnapshots
            .filter((source) => source.matching_eligible && source.source_code)
            .map((source) => ({
              id: source.source_code,
              name: `${source.source} · ${source.snapshot_date}`,
            }))}
          value={matchSources}
          onChange={(_, values) => {
            setMatchSources(values);
            setMatchPreview(null);
          }}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          sx={{ minWidth: { xs: "100%", sm: 340 }, flex: 1 }}
        />
        <JacoTextInput
          label="Лимит вызовов AI"
          type="number"
          value={matchBudget}
          onChange={(event) => setMatchBudget(event.target.value)}
          slotProps={{ htmlInput: { min: 0, max: 100 } }}
          sx={{ width: 170 }}
        />
        <JacoButton
          tone="secondary"
          disabled={!canMatch || reviewBusy || !matchSources.length}
          onClick={previewMatching}
        >
          Оценить пакет
        </JacoButton>
        <JacoButton
          disabled={!canMatch || reviewBusy || !matchPreview}
          onClick={startMatching}
        >
          Запустить подбор
        </JacoButton>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ width: "100%" }}
        >
          Оценка бесплатна. Лимит ограничивает число запросов AI в этом запуске.
        </Typography>
        {matchPreview && (
          <Typography
            variant="body2"
            sx={{ width: "100%" }}
          >
            Предварительно: {matchPreview.unresolved_candidate_pairs} новых пар в{" "}
            {matchPreview.items_needing_model} товарах JACO; до{" "}
            {matchPreview.estimated_calls_without_retries} вызовов без повторов. В этом пакете
            лимит {matchBudget || "—"}. Оценка может измениться при новом снимке или параллельном
            решении.
          </Typography>
        )}
        {matchNotice && <Typography color="success.main">{matchNotice}</Typography>}
      </Box>
    </JacoModal>
  );
}
