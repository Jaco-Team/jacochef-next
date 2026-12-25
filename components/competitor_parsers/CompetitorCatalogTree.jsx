"use client";

import { useEffect, useMemo, useState } from "react";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import HistoryIcon from "@mui/icons-material/History";
import {
  Box,
  CircularProgress,
  Collapse,
  IconButton,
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
  JacoCheckbox,
  JacoIconButton,
  JacoModal,
  JacoSearchField,
  JacoSelect,
  JacoSurface,
  JacoTextAction,
} from "@/design-system/shared/ui";
import CompetitorPriceHistory from "./CompetitorPriceHistory";
import JacoCatalogItemImage from "./JacoCatalogItemImage";

function makeTree(categories, items) {
  const nodes = new Map(
    (categories || []).map((category) => [
      Number(category.id),
      { ...category, id: Number(category.id), children: [], items: [] },
    ]),
  );
  const root = [];
  const orphan = { id: "orphan", name: "Без действующей категории", children: [], items: [] };
  for (const node of nodes.values()) {
    const parent = nodes.get(Number(node.parent_id));
    if (parent && parent.id !== node.id) parent.children.push(node);
    else root.push(node);
  }
  for (const item of items) {
    let node;
    if (item.category_source === "category" && item.category_key && item.category) {
      node = nodes.get(item.category_key);
      if (!node) {
        node = { id: item.category_key, name: item.category, children: [], items: [] };
        nodes.set(item.category_key, node);
        root.push(node);
      }
    } else if (item.category_source === "category_new" || item.category_source === undefined) {
      node = nodes.get(Number(item.category_id2));
    }
    (node || orphan).items.push(item);
  }
  if (orphan.items.length) root.push(orphan);
  const sort = (a, b) =>
    (Number(a.sort) || 0) - (Number(b.sort) || 0) || a.name.localeCompare(b.name, "ru");
  for (const node of nodes.values()) node.children.sort(sort);
  return root.sort(sort);
}

function descendants(node) {
  return [...node.items, ...node.children.flatMap(descendants)];
}

function CategoryNode({ node, query, busy, canEdit, onToggle, onOpen, depth = 0 }) {
  const [expanded, setExpanded] = useState(false);
  const all = useMemo(() => descendants(node), [node]);
  const visibleItems = node.items.filter((item) =>
    item.name.toLocaleLowerCase("ru").includes(query),
  );
  const hasVisible =
    visibleItems.length > 0 ||
    node.children.some((child) =>
      descendants(child).some((item) => item.name.toLocaleLowerCase("ru").includes(query)),
    );
  if (!hasVisible) return null;
  const active = all.filter((item) => item.target_active !== false).length;
  const open = expanded || Boolean(query);
  return (
    <Box sx={{ ml: depth ? 2 : 0, borderBottom: depth ? 0 : 1, borderColor: "divider" }}>
      <Stack
        direction="row"
        spacing={1}
        sx={{ py: 0.75, alignItems: "center" }}
      >
        <JacoCheckbox
          checked={all.length > 0 && active === all.length}
          indeterminate={active > 0 && active < all.length}
          disabled={!canEdit || busy || all.length === 0}
          onChange={(event) => onToggle(all, event.target.checked)}
          slotProps={{ input: { "aria-label": `Участие категории ${node.name}` } }}
        />
        <IconButton
          size="small"
          onClick={() => setExpanded(!expanded)}
          aria-label={`${open ? "Свернуть" : "Развернуть"} ${node.name}`}
        >
          <ExpandMoreIcon sx={{ transform: open ? "rotate(180deg)" : "none" }} />
        </IconButton>
        <Typography sx={{ fontWeight: 600, flex: 1 }}>{node.name}</Typography>
        <Typography
          variant="body2"
          color="text.secondary"
        >
          {active}/{all.length}
        </Typography>
      </Stack>
      <Collapse
        in={open}
        unmountOnExit
      >
        {node.children.map((child) => (
          <CategoryNode
            key={child.id}
            node={child}
            query={query}
            busy={busy}
            canEdit={canEdit}
            onToggle={onToggle}
            onOpen={onOpen}
            depth={depth + 1}
          />
        ))}
        {visibleItems.map((item) => (
          <Stack
            key={item.id}
            direction="row"
            spacing={1}
            sx={{ py: 0.5, ml: 5.5, pr: 1, alignItems: "center" }}
          >
            <JacoCheckbox
              checked={item.target_active !== false}
              disabled={!canEdit || busy}
              onChange={(event) => onToggle([item], event.target.checked)}
              slotProps={{ input: { "aria-label": `Участие товара ${item.name}` } }}
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <JacoTextAction
                onClick={() => onOpen(item)}
                sx={{
                  color: "text.primary",
                  fontWeight: "inherit",
                  "&:hover": { color: "text.primary" },
                }}
              >
                {item.name}
              </JacoTextAction>
            </Box>
            <Typography
              variant="body2"
              color={Number(item.price) > 0 ? "text.secondary" : "warning.main"}
            >
              {Number(item.price) > 0 ? `${item.price} ₽` : "Нет цены JACO"}
            </Typography>
          </Stack>
        ))}
      </Collapse>
    </Box>
  );
}

export default function CompetitorCatalogTree({ api, onError, canEdit = false, canMatch = false }) {
  const [cities, setCities] = useState([]);
  const [cityId, setCityId] = useState("");
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [historyOffer, setHistoryOffer] = useState(null);

  useEffect(() => {
    let active = true;
    api("get_jaco_catalog", {})
      .then((res) => {
        if (!res?.st) throw new Error(res?.message || "Не удалось загрузить каталог");
        if (active) {
          setCities(res.cities || []);
          setCityId(String(res.default_city_id || res.cities?.[0]?.id || ""));
        }
      })
      .catch((error) => {
        if (active) onError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadCatalog = async (id) => {
    const res = await api("get_jaco_catalog", { city_id: id });
    if (!res?.st) throw new Error(res?.message || "Не удалось загрузить каталог");
    setItems(res.items || []);
    setCategories(res.categories || []);
    return res;
  };

  useEffect(() => {
    if (!cityId) return;
    let active = true;
    setLoading(true);
    api("get_jaco_catalog", { city_id: cityId })
      .then((res) => {
        if (!res?.st) throw new Error(res?.message || "Не удалось загрузить каталог");
        if (active) {
          setItems(res.items || []);
          setCategories(res.categories || []);
        }
      })
      .catch((error) => {
        if (active) onError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cityId]);

  const tree = useMemo(() => makeTree(categories, items), [categories, items]);
  const activeCount = items.filter((item) => item.target_active !== false).length;
  const withoutPriceCount = items.filter((item) => !(Number(item.price) > 0)).length;
  const uncategorizedCount = tree.find((node) => node.id === "orphan")?.items.length || 0;

  const toggle = async (selection, active) => {
    if (!canEdit) return;
    const changed = selection.filter((item) => (item.target_active !== false) !== active);
    if (!changed.length) return;
    const previous = items;
    const ids = new Set(changed.map((item) => item.id));
    setItems((current) =>
      current.map((item) => (ids.has(item.id) ? { ...item, target_active: active } : item)),
    );
    setBusy(true);
    try {
      const res = await api("update_target_items", {
        changes: changed.map((item) => ({
          item_id: item.id,
          active,
          expected_version: item.target_version,
        })),
      });
      if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось сохранить выбор");
      const updated = new Map((res.items || []).map((item) => [Number(item.item_id), item]));
      setItems((current) =>
        current.map((item) => (updated.has(item.id) ? { ...item, ...updated.get(item.id) } : item)),
      );
    } catch (error) {
      setItems(previous);
      onError(error.message);
      try {
        await loadCatalog(cityId);
      } catch {
        /* Keep the previous visible state. */
      }
    } finally {
      setBusy(false);
    }
  };

  const openItem = async (item) => {
    setSelected(item);
    setDetail(null);
    setHistoryOffer(null);
    try {
      const [res, pending] = await Promise.all([
        api("get_jaco_item_history", { city_id: cityId, item_id: item.id }),
        api("get_match_review", { city_id: cityId, item_id: item.id }),
      ]);
      if (!res?.st) throw new Error(res?.message || "Не удалось загрузить историю товара");
      setDetail({
        ...res,
        proposals: pending?.st
          ? (pending.proposals || []).filter(
              (proposal) => Number(proposal.jaco_item?.id) === Number(item.id),
            )
          : [],
      });
      if (res.links?.[0]?.history) setHistoryOffer(res.links[0]);
    } catch (error) {
      onError(error.message);
      setDetail({ links: [] });
    }
  };

  const reviewProposal = async (proposalId, decision) => {
    if (!canMatch || !selected) return;
    setBusy(true);
    try {
      const res = await api("review_match", { proposal_id: proposalId, decision });
      if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось сохранить решение");
      await openItem(selected);
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <JacoSurface sx={{ p: 2.5 }}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        sx={{ mb: 2, alignItems: { xs: "stretch", md: "center" } }}
      >
        <Typography
          variant="h6"
          sx={{ flexShrink: 0 }}
        >
          Каталог JACO
        </Typography>
        <Box sx={{ width: "100%", maxWidth: { md: 300 }, minWidth: 0 }}>
          <JacoSelect
            label="Город"
            options={cities}
            value={cityId}
            allowNone={false}
            onChange={(event) => setCityId(event.target.value)}
          />
        </Box>
        <Box sx={{ width: "100%", maxWidth: { md: 300 }, minWidth: 0 }}>
          <JacoSearchField
            minLength={1}
            label="Поиск товара"
            value={query}
            onValueChange={setQuery}
            sx={{ width: "100%" }}
          />
        </Box>
      </Stack>
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mb: 2 }}
      >
        Участвует: {activeCount} из {items.length}; выключено: {items.length - activeCount}; без
        цены JACO: {withoutPriceCount}; без действующей категории: {uncategorizedCount}. Выключение
        не удаляет историю. Чекбокс категории изменяет все её товары.
      </Typography>
      {loading ? (
        <CircularProgress />
      ) : tree.length ? (
        <Box sx={{ maxHeight: "60dvh", overflowY: "auto", pr: 1 }}>
          {tree.map((node) => (
            <CategoryNode
              key={node.id}
              canEdit={canEdit}
              node={node}
              query={query.toLocaleLowerCase("ru")}
              busy={busy}
              onToggle={toggle}
              onOpen={openItem}
            />
          ))}
        </Box>
      ) : (
        <Typography>Нет товаров в каталоге.</Typography>
      )}
      <JacoModal
        open={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          setHistoryOffer(null);
        }}
        title={selected?.name || "Товар JACO"}
        maxWidth="md"
      >
        {selected && (
          <>
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: "center", mb: 2 }}
            >
              <JacoCatalogItemImage item={selected} />
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="body2"
                  sx={{ mb: 1 }}
                >
                  JACO: {Number(selected.price) > 0 ? `${selected.price} ₽` : "цена не установлена"}{" "}
                  · {selected.weight || "вес не указан"}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                >
                  {selected.composition || "Состав не указан"}
                </Typography>
              </Box>
            </Stack>
            {detail === null ? (
              <CircularProgress size={24} />
            ) : (
              <>
                {detail.links?.length ? (
                  <TableContainer sx={{ maxHeight: 250 }}>
                    <Table
                      size="small"
                      stickyHeader
                      aria-label="Связанные товары конкурентов"
                    >
                      <TableHead>
                        <TableRow>
                          <TableCell>Конкурент</TableCell>
                          <TableCell>Товар</TableCell>
                          <TableCell>Последняя цена</TableCell>
                          <TableCell>Связь</TableCell>
                          <TableCell>История</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {detail.links.map((link, index) => {
                          const latest = (link.history?.runs || []).find(
                            (run) =>
                              run.observation_status === "available" &&
                              run.item?.currency === "RUB" &&
                              Number(run.item?.final_price || run.item?.price) > 0,
                          );
                          return (
                            <TableRow key={`${link.source_code}-${link.source_item_id}-${index}`}>
                              <TableCell>{link.source}</TableCell>
                              <TableCell>{link.display_name || link.source_item_id}</TableCell>
                              <TableCell>
                                {latest
                                  ? `${latest.item.final_price || latest.item.price} ₽ · ${latest.snapshot_date}`
                                  : "—"}
                              </TableCell>
                              <TableCell>
                                {link.match_status === "confirmed"
                                  ? "Подтверждено"
                                  : "Требует проверки"}
                              </TableCell>
                              <TableCell>
                                <Tooltip title="История цен">
                                  <JacoIconButton
                                    aria-label={`История цен: ${link.source}`}
                                    onClick={() => setHistoryOffer(link)}
                                  >
                                    <HistoryIcon fontSize="small" />
                                  </JacoIconButton>
                                </Tooltip>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : (
                  <Typography>
                    Пока нет связанных товаров конкурентов. Снимки источников сохраняются независимо
                    от активности JACO.
                  </Typography>
                )}
                {detail.proposals?.length > 0 && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2">Предложения на проверке</Typography>
                    {detail.proposals.map((proposal) => (
                      <Stack
                        key={proposal.id}
                        direction={{ xs: "column", sm: "row" }}
                        spacing={1}
                        sx={{
                          py: 1,
                          borderBottom: 1,
                          borderColor: "divider",
                          alignItems: { xs: "stretch", sm: "center" },
                        }}
                      >
                        <Box sx={{ flex: 1 }}>
                          <Typography>
                            {proposal.source_name}:{" "}
                            {proposal.competitor_item?.dish_name || "Снимок недоступен"}
                          </Typography>
                          <Typography
                            variant="body2"
                            color="text.secondary"
                          >
                            {proposal.reason} · {proposal.snapshot_date}
                          </Typography>
                        </Box>
                        <JacoButton
                          disabled={!canMatch || busy || !proposal.is_current}
                          onClick={() => reviewProposal(proposal.id, "confirm")}
                        >
                          Подтвердить
                        </JacoButton>
                        <JacoButton
                          variant="outlined"
                          disabled={!canMatch || busy}
                          onClick={() => reviewProposal(proposal.id, "reject")}
                        >
                          Отклонить
                        </JacoButton>
                      </Stack>
                    ))}
                  </Box>
                )}
                {historyOffer && (
                  <CompetitorPriceHistory
                    api={api}
                    offer={{
                      source: historyOffer.source,
                      name: historyOffer.display_name || historyOffer.source_item_id,
                      source_code: historyOffer.source_code,
                      source_item_id: historyOffer.source_item_id,
                    }}
                    preloadedHistory={historyOffer.history}
                  />
                )}
              </>
            )}
          </>
        )}
      </JacoModal>
    </JacoSurface>
  );
}
