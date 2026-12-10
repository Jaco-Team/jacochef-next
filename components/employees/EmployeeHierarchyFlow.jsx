import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Stack, Typography, useMediaQuery } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FitScreenOutlinedIcon from "@mui/icons-material/FitScreenOutlined";
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import NavigateBeforeIcon from "@mui/icons-material/NavigateBefore";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import PanToolAltOutlinedIcon from "@mui/icons-material/PanToolAltOutlined";
import ZoomInOutlinedIcon from "@mui/icons-material/ZoomInOutlined";
import ZoomOutOutlinedIcon from "@mui/icons-material/ZoomOutOutlined";
import { MiniMap, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { JacoIconButton, JacoTextInput } from "@/design-system/shared/ui";
import {
  ancestorIds,
  buildHierarchyGraph,
  layoutHierarchyGraph,
  searchHierarchy,
} from "./employeeHierarchyFlow.mjs";
import { moveHierarchy } from "./employeeHierarchyMoves.mjs";
import { FlowActions, hierarchyNodeTypes } from "./EmployeeHierarchyFlowNodes";
import EmployeeHierarchyMoveDialog from "./EmployeeHierarchyMoveDialog";
import useHierarchyFlowDrag from "./useHierarchyFlowDrag";
import styles from "./EmployeeHierarchyFlow.module.css";

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 1.6;
const edgeOptions = { selectable: false, deletable: false, focusable: false };
const miniMapColors = {
  root: "var(--hierarchy-accent)",
  department: "var(--hierarchy-department-map)",
  positionGroup: "var(--hierarchy-edge)",
};
const miniMapNodeColor = (node) => miniMapColors[node.type];
const searchEdgeStyle = { stroke: "var(--hierarchy-highlight)", strokeWidth: 3 };

function Tool({ label, children, ...props }) {
  return (
    <JacoIconButton
      title={label}
      aria-label={label}
      {...props}
    >
      {children}
    </JacoIconButton>
  );
}

export default function EmployeeHierarchyFlow({
  units,
  items,
  selectedUnitId,
  disabled,
  onChange,
  onInvalid,
  onPositionClick,
}) {
  const canvas = useRef(null);
  const initializedFor = useRef(null);
  const [flow, setFlow] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [hand, setHand] = useState(false);
  const narrow = useMediaQuery((theme) => theme.breakpoints.down("sm"), { noSsr: true });
  const [miniMapOverride, setMiniMapOverride] = useState(null);
  const showMiniMap = miniMapOverride ?? !narrow;
  const [moveSource, setMoveSource] = useState(null);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [sizes, setSizes] = useState(() => new Map());
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const graph = useMemo(() => {
    if (selectedUnitId === "all") return buildHierarchyGraph(units, items);
    return buildHierarchyGraph(
      units.filter((unit) => String(unit.id) === selectedUnitId),
      items.filter((item) => String(item.unit_id) === selectedUnitId),
    );
  }, [units, items, selectedUnitId]);
  const { nodes, edges } = useMemo(
    () => layoutHierarchyGraph(graph, collapsed, sizes),
    [graph, collapsed, sizes],
  );
  const matches = useMemo(() => searchHierarchy(graph, query), [graph, query]);
  const index = Math.min(matchIndex, Math.max(0, matches.length - 1));
  const match = matches[index];
  const ancestors = useMemo(() => (match ? ancestorIds(graph, match.nodeId) : []), [graph, match]);
  const visibleEdges = useMemo(() => {
    if (!match) return edges;
    const path = new Set([match.nodeId, ...ancestors]);
    return edges.map((edge) =>
      path.has(edge.target)
        ? { ...edge, className: "hierarchy-search-path", style: searchEdgeStyle, zIndex: 1 }
        : edge,
    );
  }, [edges, match, ancestors]);

  const measure = useCallback((changes) => {
    const dimensions = changes.filter(
      (change) => change.type === "dimensions" && change.dimensions,
    );
    if (!dimensions.length) return;
    setSizes((previous) => {
      let next = previous;
      for (const { id, dimensions: size } of dimensions) {
        const old = previous.get(id);
        if (
          !size.width ||
          !size.height ||
          (old?.width === size.width && old?.height === size.height)
        )
          continue;
        if (next === previous) next = new Map(previous);
        next.set(id, size);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!match) return;
    setCollapsed((previous) => {
      if (!ancestors.some((id) => previous.has(id))) return previous;
      const next = new Set(previous);
      ancestors.forEach((id) => next.delete(id));
      return next;
    });
  }, [ancestors, match]);

  useEffect(() => {
    if (!flow || !canvas.current || !nodes.every((node) => sizes.has(node.id))) return;
    const frame = requestAnimationFrame(() => {
      if (match) {
        const selector =
          match.itemId != null
            ? `[data-hierarchy-position="${CSS.escape(String(match.itemId))}"]`
            : `[data-hierarchy-node="${CSS.escape(match.nodeId)}"]`;
        const element = canvas.current?.querySelector(selector);
        if (!element) return;
        const rect = element.getBoundingClientRect();
        const center = flow.screenToFlowPosition({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
        flow.setCenter(center.x, center.y, { zoom: Math.max(0.85, flow.getZoom()), duration: 180 });
      } else if (initializedFor.current !== selectedUnitId) {
        const root = nodes.find((node) => node.type === "root");
        if (!root) return;
        const initialZoom = 0.9;
        flow.setViewport({
          x:
            canvas.current.clientWidth / 2 -
            (root.position.x + sizes.get(root.id).width / 2) * initialZoom,
          y: 24 - root.position.y * initialZoom,
          zoom: initialZoom,
        });
      }
      initializedFor.current = selectedUnitId;
    });
    return () => cancelAnimationFrame(frame);
  }, [flow, match, nodes, selectedUnitId, sizes]);

  const toggle = (id) =>
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  useEffect(() => {
    setMoveSource(null);
  }, [selectedUnitId, disabled]);

  const requestMove = (id, name) => {
    if (!disabled && !hand) setMoveSource({ id, name });
  };
  const applyMove = (source, target) => {
    if (disabled || hand) return false;
    const result = moveHierarchy(units, items, source, target);
    if (!result) return false;
    if (result.error) {
      onInvalid?.(result.error);
      return false;
    }
    onChange(result.items, result.units);
    return true;
  };
  const drag = useHierarchyFlowDrag(
    canvas,
    flow,
    disabled || hand || Boolean(moveSource),
    applyMove,
  );
  const step = (direction) => {
    if (matches.length) setMatchIndex((index + direction + matches.length) % matches.length);
  };
  const changeQuery = (value) => {
    setMatchIndex(0);
    setQuery(value);
  };

  return (
    <Stack spacing={1}>
      <Stack
        direction="row"
        sx={{ flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1 }}
      >
        <Stack
          direction="row"
          sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.5 }}
        >
          <Tool
            label="Режим руки"
            aria-pressed={hand}
            onClick={() => setHand(!hand)}
            sx={hand ? { color: "primary.main", borderColor: "primary.main" } : undefined}
          >
            <PanToolAltOutlinedIcon fontSize="small" />
          </Tool>
          <Tool
            label="Уменьшить"
            disabled={!flow || zoom <= MIN_ZOOM}
            onClick={() => flow.zoomOut()}
          >
            <ZoomOutOutlinedIcon />
          </Tool>
          <Tool
            label="Вернуть масштаб 100%"
            onClick={() => flow?.zoomTo(1)}
            sx={{ width: 58, fontSize: 13 }}
          >
            {Math.round(zoom * 100)}%
          </Tool>
          <Tool
            label="Увеличить"
            disabled={!flow || zoom >= MAX_ZOOM}
            onClick={() => flow.zoomIn()}
          >
            <ZoomInOutlinedIcon />
          </Tool>
          <Tool
            label="Показать дерево целиком"
            onClick={() => flow?.fitView({ padding: 0.08, duration: 220 })}
          >
            <FitScreenOutlinedIcon />
          </Tool>
          <Tool
            label="Мини-карта"
            aria-pressed={showMiniMap}
            onClick={() => setMiniMapOverride(!showMiniMap)}
            sx={showMiniMap ? { color: "primary.main", borderColor: "primary.main" } : undefined}
          >
            <MapOutlinedIcon fontSize="small" />
          </Tool>
          <Tool
            label="Раскрыть все ветки"
            disabled={!collapsed.size}
            onClick={() => setCollapsed(new Set())}
          >
            <ExpandMoreIcon />
          </Tool>
        </Stack>
        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            gap: 0.5,
            maxWidth: "100%",
            width: { xs: "100%", sm: "auto" },
          }}
        >
          <JacoTextInput
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
            placeholder="Найти должность или отдел"
            inputProps={{ "aria-label": "Поиск по иерархии" }}
            onKeyDown={(event) => {
              if (event.key === "Enter") step(event.shiftKey ? -1 : 1);
            }}
            inputAdornment={{
              endAdornment: query ? (
                <Tool
                  label="Очистить поиск"
                  onClick={() => changeQuery("")}
                  sx={{ width: 26, height: 26, border: 0 }}
                >
                  <CloseIcon fontSize="small" />
                </Tool>
              ) : null,
            }}
            sx={{ flex: "1 1 260px", minWidth: 0 }}
          />
          {query.trim() && (
            <>
              <Typography
                variant="caption"
                aria-live="polite"
                sx={{ whiteSpace: "nowrap" }}
              >
                {matches.length ? `${index + 1} / ${matches.length}` : "Не найдено"}
              </Typography>
              <Tool
                label="Предыдущее совпадение"
                disabled={matches.length < 2}
                onClick={() => step(-1)}
              >
                <NavigateBeforeIcon />
              </Tool>
              <Tool
                label="Следующее совпадение"
                disabled={matches.length < 2}
                onClick={() => step(1)}
              >
                <NavigateNextIcon />
              </Tool>
            </>
          )}
        </Stack>
      </Stack>
      <Box
        ref={canvas}
        role="region"
        aria-label="Дерево React Flow"
        className={styles.canvas}
        data-hand={hand}
        {...drag.pointerHandlers}
        sx={(theme) => ({
          "--hierarchy-text": theme.palette.text.primary,
          "--hierarchy-muted": theme.palette.text.secondary,
          "--hierarchy-paper": theme.palette.background.paper,
          "--hierarchy-canvas": theme.palette.grey[50],
          "--hierarchy-border": theme.palette.divider,
          "--hierarchy-edge": theme.palette.grey[500],
          "--hierarchy-accent": theme.palette.primary.main,
          "--hierarchy-on-accent": theme.palette.primary.contrastText,
          "--hierarchy-department-map": theme.palette.primary.light,
          "--hierarchy-highlight": theme.palette.info.main,
          "& .react-flow__minimap": {
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 1,
            overflow: "hidden",
            boxShadow: 1,
            cursor: "crosshair",
          },
        })}
      >
        <FlowActions.Provider
          value={{
            disabled: disabled || hand,
            active: drag.active,
            over: drag.over,
            start: drag.start,
            requestMove,
            onPositionClick,
            collapsed,
            toggle,
            match,
          }}
        >
          <ReactFlow
            nodes={nodes}
            edges={visibleEdges}
            nodeTypes={hierarchyNodeTypes}
            defaultEdgeOptions={edgeOptions}
            onInit={setFlow}
            onNodesChange={measure}
            onMoveEnd={(_, view) => setZoom(view.zoom)}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            panOnDrag
            panOnScroll
            zoomOnScroll={false}
            zoomActivationKeyCode={["Control", "Meta"]}
            zoomOnDoubleClick={false}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesReconnectable={false}
            elementsSelectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            deleteKeyCode={null}
          >
            {showMiniMap && !drag.active && (
              <MiniMap
                pannable
                zoomable
                ariaLabel="Мини-карта иерархии"
                nodeColor={miniMapNodeColor}
                bgColor="var(--hierarchy-paper)"
                maskColor="color-mix(in srgb, var(--hierarchy-edge) 22%, transparent)"
                maskStrokeColor="var(--hierarchy-accent)"
                maskStrokeWidth={1.5}
                style={{ width: narrow ? 124 : 172, height: narrow ? 82 : 112 }}
                onClick={(_, point) => flow?.setCenter(point.x, point.y, { zoom: flow.getZoom() })}
              />
            )}
          </ReactFlow>
        </FlowActions.Provider>
        {drag.active && (
          <div
            ref={drag.previewRef}
            className={styles.preview}
          >
            {drag.active.name}
          </div>
        )}
      </Box>
      {moveSource && !disabled && (
        <EmployeeHierarchyMoveDialog
          key={moveSource.id}
          source={moveSource}
          units={units}
          items={items}
          onClose={() => setMoveSource(null)}
          onMove={applyMove}
        />
      )}
    </Stack>
  );
}
