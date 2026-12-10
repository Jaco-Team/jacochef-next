import { graphlib, layout } from "@dagrejs/dagre";
import {
  buildDepartmentForest,
  groupNodeKey,
  itemGroupKey,
  unitKeyOf,
} from "./employeeHierarchyMoves.mjs";

const departmentId = (unitKey) => `department|${unitKey}`;
const groupId = (unitKey, groupKey) => `group|${groupNodeKey(unitKey, groupKey)}`;

export function buildHierarchyGraph(units, items) {
  const { rootDepartments, departments, nestedByParent, byUnitKey } = buildDepartmentForest(
    units,
    items,
  );
  const nodes = [];
  const parentById = new Map();

  function addNode(id, type, data, parentId) {
    const node = { id, type, data, position: { x: 0, y: 0 } };
    nodes.push(node);
    parentById.set(id, parentId);
    return node;
  }

  function addDepartment(department, parentId) {
    const id = departmentId(department.unitKey);
    const node = addNode(
      id,
      "department",
      {
        unitKey: department.unitKey,
        name: department.name,
        hasChildren: department.model.roots.length > 0,
        descendantCount: 0,
      },
      parentId,
    );

    for (const group of department.model.roots) {
      node.data.descendantCount += addGroup(department, group, id);
    }
    return node.data.descendantCount;
  }

  function addGroup(department, group, parentId) {
    const { unitKey, model } = department;
    const id = groupId(unitKey, group.key);
    const nested = nestedByParent.get(groupNodeKey(unitKey, group.key)) || [];
    const children = [
      ...(model.children.get(group.key) || []).map((child) => ({
        id: groupId(unitKey, child.key),
        sort: child.sort,
        group: child,
      })),
      ...nested.map((child) => ({
        id: departmentId(child.unitKey),
        sort: child.sort,
        department: child,
      })),
    ].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id, "ru"));
    const node = addNode(
      id,
      "positionGroup",
      {
        unitKey,
        groupKey: group.key,
        members: group.members,
        hasChildren: children.length > 0,
        descendantCount: 0,
      },
      parentId,
    );

    for (const child of children) {
      node.data.descendantCount += child.group
        ? addGroup(department, child.group, id)
        : addDepartment(child.department, id);
    }
    return group.members.length + node.data.descendantCount;
  }

  const root = addNode(
    "root",
    "root",
    {
      name: "Высший уровень",
      hasChildren: rootDepartments.length > 0,
      descendantCount: 0,
    },
    null,
  );
  for (const department of rootDepartments) {
    root.data.descendantCount += addDepartment(department, root.id);
  }

  const searchEntries = [];
  for (const item of items) {
    const unitKey = unitKeyOf(item.unit_id);
    const nodeId = groupId(unitKey, itemGroupKey(item));
    if (!parentById.has(nodeId)) continue;
    searchEntries.push({
      nodeId,
      itemId: Number(item.id),
      name: item.name,
      text: `${item.name || ""} ${byUnitKey.get(unitKey)?.name || ""}`.toLocaleLowerCase("ru"),
    });
  }
  for (const department of departments) {
    searchEntries.push({
      nodeId: departmentId(department.unitKey),
      name: department.name,
      text: String(department.name || "").toLocaleLowerCase("ru"),
    });
  }
  return { nodes, parentById, searchEntries };
}

export function searchHierarchy(graph, query) {
  const needle = query.trim().toLocaleLowerCase("ru");
  return needle ? graph.searchEntries.filter((entry) => entry.text.includes(needle)) : [];
}

export function ancestorIds(graph, nodeId) {
  const ancestors = [];
  let parent = graph.parentById.get(nodeId);
  while (parent) {
    ancestors.push(parent);
    parent = graph.parentById.get(parent);
  }
  return ancestors;
}

export function layoutHierarchyGraph(graph, collapsedIds = new Set(), sizes = new Map()) {
  const tree = new graphlib.Graph()
    .setGraph({ rankdir: "TB", nodesep: 36, ranksep: 64 })
    .setDefaultEdgeLabel(() => ({}));
  const visible = [];
  const edges = [];

  // Родители записаны раньше потомков. Скрытая ветка не участвует в раскладке.
  for (const node of graph.nodes) {
    const parentId = graph.parentById.get(node.id);
    if (parentId && (!tree.hasNode(parentId) || collapsedIds.has(parentId))) continue;

    const measured = sizes.get(node.id);
    const members = node.data.members?.length;
    const width = measured?.width || (members ? members * 230 + (members - 1) * 8 + 16 : 260);
    const height = measured?.height || (members ? 120 : 80);
    tree.setNode(node.id, { width, height });
    visible.push(node);
    if (parentId) {
      tree.setEdge(parentId, node.id);
      edges.push({
        id: `edge|${node.id}`,
        source: parentId,
        target: node.id,
        type: "smoothstep",
      });
    }
  }

  // Дерево уже упорядочено по sort. Перестановка веток для уменьшения пересечений тут не нужна.
  layout(tree, { disableOptimalOrderHeuristic: true });
  const nodes = visible.map((node) => {
    const { x, y, width, height } = tree.node(node.id);
    return {
      ...node,
      measured: sizes.get(node.id),
      position: { x: x - width / 2, y: y - height / 2 },
    };
  });
  return { nodes, edges };
}
