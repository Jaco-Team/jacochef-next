"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import RefreshIcon from "@mui/icons-material/Refresh";
import {
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  JacoAlert,
  JacoExcelButton,
  JacoIconButton,
  JacoSearchField,
  JacoSelect,
  JacoStatusChip,
  JacoSurface,
  JacoTextAction,
} from "@/design-system/shared/ui";
import CompetitorDetail from "./CompetitorDetail";
import useCatalogExport from "./useCatalogExport";

const collator = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });
const columns = [
  { key: "name", label: "Конкурент" },
  { key: "city", label: "Город" },
  { key: "item_count", label: "Товаров" },
  { key: "snapshot_date", label: "Снимок" },
];

export default function CompetitorDirectory({ api, canViewItems = true, canExport = false }) {
  const { exportCatalog, exporting, exportError } = useCatalogExport(api);
  const [search, setSearch] = useState("");
  const [cityId, setCityId] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [sort, setSort] = useState({ key: "name", direction: "asc" });
  const apiRef = useRef(api);
  apiRef.current = api;

  useEffect(() => {
    const abort = new AbortController();
    let active = true;
    setLoading(true);
    setError("");
    apiRef
      .current(
        "get_competitors",
        {
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(cityId !== "" ? { city_id: Number(cityId) } : {}),
        },
        { signal: abort.signal },
      )
      .then((response) => {
        if (!response?.st || !Array.isArray(response.competitors)) {
          throw new Error(
            response?.text || response?.message || "Не удалось загрузить конкурентов",
          );
        }
        if (active) setResult(response);
      })
      .catch((failure) => {
        if (active && !abort.signal.aborted)
          setError(failure.message || "Не удалось загрузить конкурентов");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      abort.abort();
    };
  }, [search, cityId, refresh]);

  const rows = useMemo(() => {
    const markets = [];
    for (const competitor of result?.competitors || []) {
      const sources = Array.isArray(competitor.sources) ? competitor.sources : [];
      for (const market of Array.isArray(competitor.markets) ? competitor.markets : []) {
        if (
          !market.catalog_available ||
          (cityId !== "" && Number(market.city_id) !== Number(cityId))
        )
          continue;
        const source = sources.find(
          (item) => item.catalog_available && Number(item.id) === Number(market.source_id),
        );
        if (!source) continue;
        markets.push({
          key: `${competitor.id}:${market.city_id}`,
          competitor_id: competitor.id,
          competitor_name: competitor.name,
          city_id: market.city_id,
          city: market.city_name,
          name: `${competitor.name} · ${market.city_name}`,
          item_count: Number(source.catalog_run?.item_count) || 0,
          snapshot_date: source.catalog_run?.snapshot_date || "",
          coverage: source.catalog_coverage,
          shared:
            source.catalog_scope === "shared" &&
            Array.isArray(source.market_cities) &&
            source.market_cities.length > 1,
        });
      }
    }
    return markets
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        const comparison =
          sort.key === "item_count"
            ? a.row.item_count - b.row.item_count
            : collator.compare(String(a.row[sort.key] || ""), String(b.row[sort.key] || ""));
        return (sort.direction === "asc" ? comparison : -comparison) || a.index - b.index;
      })
      .map(({ row }) => row);
  }, [result, cityId, sort]);
  const changeSort = (key) =>
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  return (
    <JacoSurface sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        <Stack
          direction="row"
          sx={{ justifyContent: "space-between", alignItems: "center", gap: 2 }}
        >
          <Typography variant="h6">Конкуренты</Typography>
          <Stack
            direction="row"
            spacing={1}
          >
            {canExport && (
              <JacoExcelButton
                appearance="filled"
                loading={exporting}
                disabled={loading || rows.length === 0}
                label="Выгрузить каталоги по фильтрам"
                onClick={() =>
                  exportCatalog(
                    "export_all",
                    {
                      search: search.trim(),
                      ...(cityId !== "" ? { city_id: Number(cityId) } : {}),
                    },
                    `competitor_catalogs_${cityId || "all"}_${Date.now()}.xlsx`,
                  )
                }
              />
            )}
            <Tooltip title="Обновить список">
              <JacoIconButton
                aria-label="Обновить список конкурентов"
                disabled={loading}
                onClick={() => setRefresh((value) => value + 1)}
              >
                <RefreshIcon />
              </JacoIconButton>
            </Tooltip>
          </Stack>
        </Stack>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
        >
          <JacoSelect
            label="Город"
            noneLabel="Все города"
            options={result?.cities || []}
            value={cityId}
            onChange={(event) => setCityId(event.target.value === "none" ? "" : event.target.value)}
            sx={{ width: { xs: "100%", sm: 280 }, minWidth: 0 }}
          />
          <JacoSearchField
            label="Поиск"
            placeholder="Название конкурента"
            value={search}
            debounceMs={350}
            minLength={1}
            onValueChange={setSearch}
            sx={{ flex: 1, minWidth: 0 }}
          />
        </Stack>
        {exportError && <JacoAlert severity="error">{exportError}</JacoAlert>}
        {error && <JacoAlert severity="error">{error}</JacoAlert>}
        {loading && (
          <Typography
            role="status"
            variant="body2"
            color="text.secondary"
          >
            Загрузка конкурентов…
          </Typography>
        )}
        {!loading && !error && result?.registry_ready === false && (
          <JacoAlert severity="info">
            Реестр конкурентов ещё не подготовлен. Требуется установка схемы и синхронизация реестра
            на сервере.
          </JacoAlert>
        )}
        <TableContainer sx={{ maxHeight: "50dvh", overflow: "auto" }}>
          <Table
            size="small"
            stickyHeader
            aria-label="Конкуренты и доступные меню"
            sx={{ minWidth: 680 }}
          >
            <TableHead>
              <TableRow>
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    sortDirection={sort.key === column.key ? sort.direction : false}
                  >
                    <TableSortLabel
                      active={sort.key === column.key}
                      direction={sort.key === column.key ? sort.direction : "asc"}
                      onClick={() => changeSort(column.key)}
                    >
                      {column.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {!error &&
                rows.map((row) => (
                  <TableRow
                    key={row.key}
                    hover
                    tabIndex={0}
                    aria-label={`Меню конкурента ${row.name}`}
                    onClick={() => setSelected(row)}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        setSelected(row);
                      }
                    }}
                    sx={{
                      cursor: "pointer",
                      "&:focus-visible": {
                        outline: (theme) => `2px solid ${theme.palette.primary.main}`,
                        outlineOffset: -2,
                      },
                    }}
                  >
                    <TableCell>
                      <Stack
                        spacing={0.5}
                        sx={{ alignItems: "flex-start" }}
                      >
                        <JacoTextAction
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelected(row);
                          }}
                        >
                          {row.name}
                        </JacoTextAction>
                        {row.shared && (
                          <JacoStatusChip
                            label="Единый прайс"
                            tone="neutral"
                            variant="soft"
                          />
                        )}
                        {row.coverage === "partial" && (
                          <JacoStatusChip
                            label="Частично"
                            tone="warning"
                            variant="soft"
                          />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>{row.city}</TableCell>
                    <TableCell>{row.item_count}</TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{row.snapshot_date || "—"}</TableCell>
                  </TableRow>
                ))}
              {!loading && !error && result?.registry_ready !== false && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4}>Конкуренты не найдены.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Stack>
      {selected && (
        <CompetitorDetail
          key={selected.key}
          competitorId={selected.competitor_id}
          name={selected.competitor_name}
          cityId={String(selected.city_id)}
          api={api}
          canViewItems={canViewItems}
          canExport={canExport}
          onClose={() => setSelected(null)}
        />
      )}
    </JacoSurface>
  );
}
