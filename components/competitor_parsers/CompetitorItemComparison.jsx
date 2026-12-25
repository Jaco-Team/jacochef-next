"use client";

import { useEffect, useRef, useState } from "react";
import HistoryIcon from "@mui/icons-material/History";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import {
  Box,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import { JacoAutocomplete, JacoButton, JacoIconButton, JacoModal } from "@/design-system/shared/ui";

import JacoCatalogItemImage from "./JacoCatalogItemImage";
import { portionLabel } from "./priceMatchLabels";

const priceLabel = (item) =>
  item?.price != null
    ? `${item.price} ${item.currency === "RUB" ? "₽" : item.currency || "₽"}`
    : "—";

export default function CompetitorItemComparison({
  api,
  cityId,
  row,
  snapshotDate,
  onError,
  onChanged,
  onHistory,
  canMatch = false,
}) {
  const [showAll, setShowAll] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [picker, setPicker] = useState(null);
  const [options, setOptions] = useState([]);
  const [selection, setSelection] = useState(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [expectedMatchId, setExpectedMatchId] = useState(null);
  const catalogSequence = useRef(0);
  const catalogInitialized = useRef(false);
  const itemId = row.item.id;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    api("get_item_competitors", {
      city_id: cityId,
      item_id: itemId,
      snapshot_date: snapshotDate || undefined,
    })
      .then((res) => {
        if (!res?.st)
          throw new Error(res?.message || res?.text || "Не удалось загрузить конкурентов");
        if (active) setDetail(res);
      })
      .catch((error) => {
        if (active) {
          setLoadError(true);
          onError(error.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, cityId, row, snapshotDate]);

  useEffect(() => {
    if (!picker) return;
    const sequence = ++catalogSequence.current;
    setCatalogLoading(true);
    const timer = setTimeout(
      async () => {
        try {
          const res = await api("get_match_catalog", {
            city_id: cityId,
            item_id: itemId,
            source_id: picker.source_id,
            search,
            page,
          });
          if (!res?.st)
            throw new Error(res?.message || res?.text || "Не удалось загрузить каталог конкурента");
          if (sequence !== catalogSequence.current) return;
          setOptions((current) =>
            page === 1 ? res.items || [] : [...current, ...(res.items || [])],
          );
          setHasMore(Boolean(res.has_more));

          if (!catalogInitialized.current) {
            if (!search && (res.expected_match_id ?? null) === expectedMatchId) {
              setSelection(res.selected_item || null);
            }
            catalogInitialized.current = true;
          }
        } catch (error) {
          if (sequence === catalogSequence.current) onError(error.message);
        } finally {
          if (sequence === catalogSequence.current) setCatalogLoading(false);
        }
      },
      search ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
      catalogSequence.current++;
    };
  }, [api, cityId, itemId, picker, search, page, expectedMatchId]);

  const openPicker = (competitor) => {
    if (!canMatch) return;
    catalogInitialized.current = false;
    setOptions([]);
    setCatalogLoading(true);
    setSelection(competitor.offer || null);
    setSearch("");
    setPage(1);
    setHasMore(false);
    setExpectedMatchId(competitor.expected_match_id ?? null);
    setPicker(competitor);
  };

  const unlinking = expectedMatchId != null && !selection;

  const save = async () => {
    if (!canMatch || !picker || saving || catalogLoading || (!selection && !unlinking)) return;
    setSaving(true);
    try {
      const res = await api("set_manual_match", {
        city_id: cityId,
        item_id: itemId,
        source_id: picker.source_id,
        expected_match_id: expectedMatchId,
        ...(unlinking
          ? { operation: "unlink", snapshot_date: snapshotDate || undefined }
          : { snapshot_item_id: selection.id, snapshot_reference: selection.snapshot_reference }),
      });
      if (!res?.st)
        throw new Error(res?.message || res?.text || "Не удалось сохранить сопоставление");
      setDetail(res);
      setPicker(null);
      onChanged();
    } catch (error) {
      onError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const competitors = detail?.competitors || [];
  const visibleCompetitors = competitors.filter((competitor) =>
    showAll
      ? competitor.can_select || competitor.expected_match_id != null || competitor.offer
      : competitor.offer,
  );
  const item = detail?.item || row.item;
  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 2 }}>
        <JacoCatalogItemImage item={item} />
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={600}>{item.name}</Typography>
          <Typography
            variant="body2"
            color="text.secondary"
          >
            {item.composition || "Состав не указан"}
          </Typography>
          <Typography
            variant="body2"
            sx={{ mt: 0.5 }}
          >
            Вес: {item.weight || "—"} · {item.price != null ? `${item.price} ₽` : "Цена не указана"}
          </Typography>
        </Box>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1 }}>
        <JacoButton
          tone={showAll ? "primary" : "secondary"}
          aria-pressed={showAll}
          onClick={() => setShowAll((current) => !current)}
        >
          {showAll ? "Сравнение" : "Показать все"}
        </JacoButton>
      </Box>
      {loading ? (
        <CircularProgress aria-label="Загрузка конкурентов" />
      ) : loadError ? (
        <Typography color="error">Не удалось загрузить конкурентов</Typography>
      ) : (
        <TableContainer>
          <Table
            size="small"
            aria-label="Сопоставления товара по конкурентам"
          >
            <TableHead>
              <TableRow>
                <TableCell>Конкурент</TableCell>
                <TableCell>Товар</TableCell>
                <TableCell>Вес</TableCell>
                <TableCell align="right">Цена, ₽</TableCell>
                <TableCell align="right">Действия</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visibleCompetitors.map((competitor) => {
                const offer = competitor.offer;
                return (
                  <TableRow key={competitor.source_id}>
                    <TableCell>{competitor.source_name}</TableCell>
                    <TableCell>
                      {offer ? (
                        <Tooltip title={offer.composition || "Состав не указан"}>
                          <span>{offer.name}</span>
                        </Tooltip>
                      ) : (
                        "Не выбран"
                      )}
                    </TableCell>
                    <TableCell>{portionLabel(offer)}</TableCell>
                    <TableCell align="right">
                      {offer ? (
                        <Tooltip title={`Снимок: ${offer.snapshot_date || "—"}`}>
                          <span>{priceLabel(offer)}</span>
                        </Tooltip>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      <Box
                        sx={{
                          display: "flex",
                          gap: 1,
                          alignItems: "center",
                          justifyContent: "flex-end",
                        }}
                      >
                        {offer && (
                          <Tooltip title="История цен">
                            <JacoIconButton
                              aria-label={`История цен: ${competitor.source_name}`}
                              onClick={() =>
                                onHistory({
                                  ...offer,
                                  source: competitor.source_name,
                                  source_code: competitor.source_code,
                                })
                              }
                            >
                              <HistoryIcon fontSize="small" />
                            </JacoIconButton>
                          </Tooltip>
                        )}
                        {competitor.expected_match_id != null ? (
                          <Tooltip title="Изменить аналог">
                            <span>
                              <JacoIconButton
                                aria-label={`Изменить аналог: ${competitor.source_name}`}
                                disabled={!canMatch}
                                onClick={() => openPicker(competitor)}
                              >
                                <EditOutlinedIcon fontSize="small" />
                              </JacoIconButton>
                            </span>
                          </Tooltip>
                        ) : (
                          <Tooltip
                            title={competitor.can_select ? "" : "Нет пригодного снимка каталога"}
                          >
                            <span>
                              <JacoButton
                                compact
                                tone="secondary"
                                disabled={!canMatch || !competitor.can_select}
                                onClick={() => openPicker(competitor)}
                              >
                                Выбрать
                              </JacoButton>
                            </span>
                          </Tooltip>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })}
              {!visibleCompetitors.length && (
                <TableRow>
                  <TableCell colSpan={5}>
                    {showAll
                      ? "Нет подходящих товаров у активных конкурентов"
                      : "Нет выбранных аналогов"}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <JacoModal
        open={Boolean(picker)}
        onClose={() => {
          if (!saving) setPicker(null);
        }}
        title={picker ? `${picker.source_name}: ${item.name}` : "Выбор аналога"}
        maxWidth="sm"
        actions={
          <>
            <JacoButton
              tone="secondary"
              disabled={saving}
              onClick={() => setPicker(null)}
            >
              Отмена
            </JacoButton>
            <JacoButton
              loading={saving}
              disabled={!canMatch || saving || (!selection && !unlinking) || catalogLoading}
              onClick={save}
            >
              {unlinking
                ? "Удалить аналог"
                : expectedMatchId != null
                  ? "Заменить аналог"
                  : "Сохранить"}
            </JacoButton>
          </>
        }
      >
        <JacoAutocomplete
          label="Товар конкурента"
          options={options}
          value={selection}
          loading={catalogLoading}
          disabled={saving}
          getOptionLabel={(option) => `${option.name} (${priceLabel(option)})`}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          filterOptions={(items) => items}
          onInputChange={(_, value, reason) => {
            if (reason === "input" || reason === "clear") {
              setSearch(value);
              setPage(1);
            }
          }}
          onChange={(_, value) => setSelection(value)}
          noOptionsText={catalogLoading ? "Загрузка…" : "Нет подходящих товаров"}
        />
        {hasMore && (
          <JacoButton
            tone="secondary"
            disabled={catalogLoading || saving}
            onClick={() => setPage((current) => current + 1)}
            sx={{ mt: 1.5 }}
          >
            Показать ещё
          </JacoButton>
        )}
        {unlinking && !catalogLoading && (
          <Typography
            variant="body2"
            sx={{ mt: 2 }}
          >
            Аналог исчезнет из сравнения. Собранные цены и история решений сохранятся.
          </Typography>
        )}
        {selection && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="body2">{selection.composition || "Состав не указан"}</Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mt: 0.5 }}
            >
              Вес: {portionLabel(selection)}
            </Typography>
            {selection.comparison_eligibility?.reasons?.length > 0 && (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 1 }}
              >
                {selection.comparison_eligibility.reasons.join(". ")}
              </Typography>
            )}
          </Box>
        )}
      </JacoModal>
    </>
  );
}
