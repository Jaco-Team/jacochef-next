import { Stack, Typography } from "@mui/material";
import { JacoButton, JacoModal, JacoSelect } from "@/design-system/shared/ui";
import CompetitorAdsChallenge from "./CompetitorAdsChallenge";
import { DEVICES, REGIONS } from "./competitorAdsReportOptions";

export default function CompetitorAdsCollectorDialogs({
  collectorDraft, setCollectorDraft, challenge, setChallenge, startChallenge, completeChallenge,
  busy, canRun, available, queries, api, onError,
}) {
  return (
    <>
      <JacoModal
        open={Boolean(collectorDraft)}
        onClose={() => {
          if (!busy) setCollectorDraft(null);
        }}
        title="Ручной сбор рекламы"
        maxWidth="sm"
        actions={
          <>
            <JacoButton
              tone="secondary"
              disabled={busy}
              onClick={() => setCollectorDraft(null)}
            >
              Отмена
            </JacoButton>
            <JacoButton
              loading={busy}
              disabled={
                !canRun || !available || !collectorDraft?.query
              }
              onClick={startChallenge}
            >
              Открыть
            </JacoButton>
          </>
        }
      >
        {collectorDraft && (
          <Stack spacing={2}>
            <JacoSelect
              label="Сохранённый запрос"
              allowNone={false}
              options={[
                ...new Set(
                  [...queries, collectorDraft.query].filter(Boolean),
                ),
              ].map((value) => ({ id: value, name: value }))}
              value={collectorDraft.query}
              disabled={busy}
              onChange={(event) =>
                setCollectorDraft({ ...collectorDraft, query: event.target.value })
              }
            />
            <JacoSelect
              label="Город"
              allowNone={false}
              options={REGIONS}
              value={collectorDraft.region_id}
              disabled={busy}
              onChange={(event) =>
                setCollectorDraft({ ...collectorDraft, region_id: Number(event.target.value) })
              }
            />
            <JacoSelect
              label="Устройство"
              allowNone={false}
              options={DEVICES}
              value={collectorDraft.device}
              disabled={busy}
              onChange={(event) =>
                setCollectorDraft({ ...collectorDraft, device: event.target.value })
              }
            />
            <Typography variant="body2">
              При необходимости решите CAPTCHA и нажмите «Продолжить сбор». Объявления появятся в
              отчёте после сохранения.
            </Typography>
          </Stack>
        )}
      </JacoModal>
      {challenge && (
        <CompetitorAdsChallenge
          key={challenge.id}
          api={api}
          onError={onError}
          session={challenge}
          onClose={() => setChallenge(null)}
          onCompleted={completeChallenge}
        />
      )}
    </>
  );
}
