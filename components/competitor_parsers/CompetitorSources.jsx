"use client";

import { useState } from "react";
import Link from "next/link";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import {
  Chip,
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
  JacoButton,
  JacoExcelButton,
  JacoFieldSwitch,
  JacoIconButton,
  JacoSearchField,
  JacoSelect,
  JacoSurface,
  JacoSwitch,
} from "@/design-system/shared/ui";
import CompetitorSourceHistory from "./CompetitorSourceHistory";
import { competitorStatusColorMap } from "./useCompetitorParsersStore";
import { formatValue, getStatusLabel } from "./utils";

const RUN_MODES = [
  { id: "automatic", name: "Автоматический" },
  { id: "manual", name: "Ручной" },
];

export default function CompetitorSources({
  sources,
  cities,
  jobs,
  filters,
  setFilters,
  api,
  onError,
  onRefresh,
  onItems,
  onRun,
  onRunAll,
  runLoading,
  onExport,
  onExportAll,
  canRun,
  canEdit,
  canViewItems,
  canExport,
}) {
  const [historySource, setHistorySource] = useState(null);
  const [saving, setSaving] = useState(null);
  const [searchResetKey, setSearchResetKey] = useState(0);

  const updateSource = async (source, patch) => {
    if (!canEdit) return;
    setSaving(source.code);
    try {
      const res = await api("update_source_settings", {
        source_code: source.code,
        is_enabled: Boolean(source.is_enabled),
        run_mode: source.run_mode || "automatic",
        expected_version: source.settings_version ?? 0,
        ...patch,
      });
      if (!res?.st) {
        throw new Error(res?.text || res?.message || "Не удалось сохранить источник");
      }
      onRefresh();
    } catch (error) {
      onError?.(error.message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <JacoSurface sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        sx={{ justifyContent: "space-between", gap: 2, mb: 2, alignItems: { md: "center" } }}
      >
        <Typography variant="h6">Источники</Typography>
        <Stack
          direction="row"
          sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}
        >
          {canRun && (
            <JacoButton
              loading={runLoading}
              disabled={runLoading}
              onClick={() => onRunAll()}
            >
              Запустить сбор
            </JacoButton>
          )}
          <JacoButton
            tone="secondary"
            onClick={() => {
              setSearchResetKey((value) => value + 1);
              setFilters({ enabled_only: true, search: "", city_id: "" });
            }}
          >
            Сбросить
          </JacoButton>
          <Tooltip title="Обновить данные">
            <JacoIconButton
              aria-label="Обновить данные"
              onClick={onRefresh}
            >
              <RefreshIcon />
            </JacoIconButton>
          </Tooltip>
          <JacoExcelButton
            appearance="filled"
            label="Экспорт всех данных в Excel"
            onClick={onExportAll}
            disabled={!canExport}
          />
        </Stack>
      </Stack>
      <Stack
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "220px minmax(200px, 280px) minmax(240px, 1fr)",
          },
          alignItems: "center",
          gap: 2,
          mb: 2,
          minWidth: 0,
        }}
      >
        <JacoFieldSwitch
          label="Только активные"
          size="small"
          slotProps={{ input: { "aria-label": "Только активные" } }}
          checked={Boolean(filters.enabled_only)}
          onChange={(event) => setFilters({ enabled_only: event.target.checked })}
          sx={{ minWidth: 0, width: "100%" }}
        />
        <JacoSelect
          label="Город"
          noneLabel="Все города"
          options={[...(cities || []), { id: 0, name: "География не подтверждена" }]}
          value={filters.city_id ?? ""}
          onChange={(event) =>
            setFilters({
              city_id: event.target.value === "none" ? "" : event.target.value,
            })
          }
          sx={{ minWidth: 0, width: "100%" }}
        />
        <JacoSearchField
          key={searchResetKey}
          debounceMs={350}
          minLength={2}
          label="Поиск"
          placeholder="Поиск по названию"
          value={filters.search}
          onValueChange={(value) => setFilters({ search: value })}
          sx={{ minWidth: 0, width: "100%" }}
        />
      </Stack>
      <TableContainer sx={{ overflow: "auto", maxHeight: "65dvh" }}>
        <Table
          stickyHeader
          size="small"
        >
          <TableHead>
            <TableRow>
              <TableCell>Название</TableCell>
              <TableCell>Город</TableCell>
              <TableCell>Активен</TableCell>
              <TableCell>Сбор</TableCell>
              <TableCell>Статус</TableCell>
              <TableCell>Товаров</TableCell>
              <TableCell>Ошибок</TableCell>
              <TableCell>Попытка</TableCell>
              <TableCell>Последний</TableCell>
              <TableCell align="right">Действия</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sources.length === 0 && (
              <TableRow>
                <TableCell colSpan={10}>Нет данных</TableCell>
              </TableRow>
            )}
            {sources.map((source) => {
              const last = source.last_run;
              const activeJob = jobs.find(
                (job) =>
                  job.source_code === source.code && ["queued", "running"].includes(job.status),
              );
              const status = activeJob?.status || last?.status;
              const pending = saving === source.code;

              return (
                <TableRow key={source.id}>
                  <TableCell>
                    <Stack spacing={0.5}>
                      <Typography fontWeight={700}>{source.name}</Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                      >
                        {source.code}
                      </Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>{source.city_name || "География не подтверждена"}</TableCell>
                  <TableCell>
                    <JacoSwitch
                      size="small"
                      checked={Boolean(source.is_enabled)}
                      disabled={!canEdit || Boolean(saving)}
                      onChange={(event) =>
                        updateSource(source, { is_enabled: event.target.checked })
                      }
                      slotProps={{ input: { "aria-label": `Активен ${source.name}` } }}
                    />
                  </TableCell>
                  <TableCell>
                    {source.manual_required ? (
                      <Typography variant="body2">Требует подключения</Typography>
                    ) : (
                      <JacoSelect
                        label="Режим сбора"
                        allowNone={false}
                        options={RUN_MODES}
                        value={source.run_mode || "automatic"}
                        disabled={!canEdit || Boolean(saving)}
                        onChange={(event) => updateSource(source, { run_mode: event.target.value })}
                        sx={{ minWidth: 160 }}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={competitorStatusColorMap[status] || "default"}
                      label={getStatusLabel(status)}
                    />
                  </TableCell>
                  <TableCell>{last?.item_count ?? "—"}</TableCell>
                  <TableCell>
                    {last?.error_count > 0 ? (
                      <JacoButton
                        tone="secondary"
                        compact
                        disabled={!canViewItems}
                        onClick={() => setHistorySource(source)}
                      >
                        {last.error_count}
                      </JacoButton>
                    ) : (
                      (last?.error_count ?? "—")
                    )}
                  </TableCell>
                  <TableCell>{formatValue(last?.snapshot_date)}</TableCell>
                  <TableCell>{formatValue(source.last_good_run?.snapshot_date)}</TableCell>
                  <TableCell align="right">
                    <Stack
                      direction="row"
                      sx={{ justifyContent: "flex-end", alignItems: "center", gap: 1 }}
                    >
                      <JacoButton
                        tone="secondary"
                        compact
                        onClick={() => onItems(source)}
                        disabled={!canViewItems || !last?.item_count}
                      >
                        Товары
                      </JacoButton>
                      <Tooltip title="История сбора">
                        <span>
                          <JacoIconButton
                            aria-label={`История сбора ${source.name}`}
                            onClick={() => setHistorySource(source)}
                            disabled={!canViewItems}
                          >
                            <HistoryOutlinedIcon fontSize="small" />
                          </JacoIconButton>
                        </span>
                      </Tooltip>
                      <Tooltip
                        title={
                          source.manual_required
                            ? "Требует подключения источника"
                            : `Запустить ${source.name}`
                        }
                      >
                        <span>
                          <JacoIconButton
                            aria-label={`Запустить ${source.name}`}
                            onClick={() => onRun(source.code)}
                            disabled={
                              !canRun ||
                              source.can_run === false ||
                              !source.is_enabled ||
                              Boolean(activeJob) ||
                              pending
                            }
                          >
                            <PlayArrowIcon fontSize="small" />
                          </JacoIconButton>
                        </span>
                      </Tooltip>
                      {source.base_url && (
                        <JacoIconButton
                          component={Link}
                          href={source.base_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Сайт ${source.name}`}
                        >
                          <OpenInNewIcon fontSize="small" />
                        </JacoIconButton>
                      )}
                      <JacoExcelButton
                        appearance="outlined"
                        label={`Экспорт ${source.name} в Excel`}
                        onClick={() => onExport(source)}
                        disabled={
                          !canExport ||
                          !(source.last_good_run?.snapshot_date || last?.snapshot_date)
                        }
                      />
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {historySource && (
        <CompetitorSourceHistory
          key={historySource.code}
          source={historySource}
          api={api}
          onClose={() => setHistorySource(null)}
          onViewItems={(source, run) => {
            setHistorySource(null);
            onItems(source, run);
          }}
        />
      )}
    </JacoSurface>
  );
}
