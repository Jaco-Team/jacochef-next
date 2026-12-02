"use client";

import { useEffect, useState } from "react";
import { Stack, Typography } from "@mui/material";
import {
  JacoAlert,
  JacoButton,
  JacoModal,
  JacoSelect,
  JacoSurface,
} from "@/design-system/shared/ui";
import { getStatusLabel } from "./utils";

const JOB_ERRORS = {
  queue_dispatch_failed: "Не удалось передать задание в очередь",
  worker_lease_expired: "Истекло время выполнения обработчика",
  worker_timeout_or_failure: "Обработчик завершился с ошибкой или превысил время ожидания",
  source_job_failed: "Не удалось выполнить задание сбора",
  parser_failed: "Парсер завершился с ошибкой",
};

const runKey = (run) => (run?.id ? `run:${run.id}` : `date:${run?.snapshot_date}`);

export default function CompetitorSourceHistory({ source, api, onClose, onViewItems }) {
  const [runs, setRuns] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [jobsTruncated, setJobsTruncated] = useState(false);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState("");
  const [details, setDetails] = useState(null);

  useEffect(() => {
    let active = true;
    api("get_runs", { source_code: source.code, limit: 100 })
      .then((res) => {
        if (!res?.st) {
          throw new Error(res?.text || res?.message || "Не удалось загрузить историю");
        }
        if (!active) return;
        setRuns(res.runs || []);
        setJobs(res.jobs || []);
        setJobsTruncated(Boolean(res.jobs_truncated));
        setSelected(res.runs?.length ? runKey(res.runs[0]) : "");
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, source.code]);

  const run = runs.find((item) => runKey(item) === selected);
  const archivedIds = new Set(runs.filter((item) => item.id).map((item) => Number(item.id)));
  const queueAttempts = jobs.filter(
    (job) => !job.archive_run_id || !archivedIds.has(Number(job.archive_run_id)),
  );
  useEffect(() => {
    if (!run) return;
    let active = true;
    setDetailsLoading(true);
    setDetails(null);
    setError("");
    api("get_source_errors", {
      source_code: source.code,
      ...(run.id ? { run_id: run.id } : { snapshot_date: run.snapshot_date }),
    })
      .then((res) => {
        if (!res?.st) {
          throw new Error(res?.text || res?.message || "Не удалось загрузить ошибки");
        }
        if (active) setDetails(res);
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setDetailsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, source.code, run]);

  return (
    <JacoModal
      open
      onClose={onClose}
      title={`История сбора · ${source.name}`}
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
        {loading && <Typography>Загрузка истории…</Typography>}
        {error && <JacoAlert severity="error">{error}</JacoAlert>}
        {!loading && runs.length === 0 && !error && (
          <Typography>Сохранённых снимков нет.</Typography>
        )}
        {queueAttempts.length > 0 && (
          <Stack spacing={1}>
            <Typography variant="subtitle2">Очередь и обработка</Typography>
            {queueAttempts.map((job) => (
              <JacoSurface
                key={job.id}
                sx={{ p: 2 }}
              >
                <Stack spacing={0.5}>
                  <Typography variant="body2">
                    {job.status === "worker_stale"
                      ? "Нет ответа от обработчика"
                      : getStatusLabel(job.status)}
                    {job.queued_at ? ` · ${job.queued_at}` : ""}
                  </Typography>
                  {job.error_code && (
                    <Typography variant="body2">
                      {JOB_ERRORS[job.error_code] || "Ошибка выполнения задания"}
                    </Typography>
                  )}
                  {job.started_at && (
                    <Typography variant="caption">Начало: {job.started_at}</Typography>
                  )}
                  {job.finished_at && (
                    <Typography variant="caption">Завершение: {job.finished_at}</Typography>
                  )}
                </Stack>
              </JacoSurface>
            ))}
            {jobsTruncated && (
              <Typography variant="caption">Показаны последние 30 заданий.</Typography>
            )}
          </Stack>
        )}
        {runs.length > 0 && (
          <JacoSelect
            label="Запуск"
            allowNone={false}
            value={selected}
            options={runs.map((item) => ({
              id: runKey(item),
              name: `${item.finished_at || item.snapshot_date} · ${getStatusLabel(item.status)} · товаров ${item.item_count} · ошибок ${item.error_count}`,
            }))}
            onChange={(event) => setSelected(event.target.value)}
          />
        )}
        {run && (
          <Stack
            direction="row"
            sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}
          >
            <Typography>
              {getStatusLabel(run.status)} · Товаров {run.item_count} · Ошибок {run.error_count}
            </Typography>
            <JacoButton
              tone="secondary"
              disabled={!run.item_count}
              onClick={() => onViewItems(source, run)}
            >
              Товары запуска
            </JacoButton>
          </Stack>
        )}
        {detailsLoading && <Typography>Загрузка ошибок…</Typography>}
        {details && details.errors?.length === 0 && (
          <Typography>Ошибок в сохранённых данных запуска нет.</Typography>
        )}
        {details?.errors?.map((item, index) => (
          <JacoSurface
            key={index}
            sx={{ p: 2 }}
          >
            <Stack spacing={1}>
              <Typography variant="subtitle2">
                {item.stage || "Ошибка сбора"}
                {item.created_at ? ` · ${item.created_at}` : ""}
              </Typography>
              <Typography sx={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
                {item.message}
              </Typography>
              {Object.entries(item.context || {}).map(([key, value]) => (
                <Typography
                  key={key}
                  variant="caption"
                  sx={{ overflowWrap: "anywhere" }}
                >
                  {key}: {String(value)}
                </Typography>
              ))}
            </Stack>
          </JacoSurface>
        ))}
        {details?.truncated && (
          <Typography variant="caption">Показаны первые 50 ошибок.</Typography>
        )}
      </Stack>
    </JacoModal>
  );
}
