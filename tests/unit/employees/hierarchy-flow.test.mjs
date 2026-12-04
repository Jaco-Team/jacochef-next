import assert from "node:assert/strict";
import test from "node:test";
import { moveHierarchy } from "../../../components/employees/employeeHierarchyMoves.mjs";
import {
  ancestorIds,
  buildHierarchyGraph,
  layoutHierarchyGraph,
  searchHierarchy,
} from "../../../components/employees/employeeHierarchyFlow.mjs";

const units = [
  { id: 1, name: "Офис" },
  { id: 2, name: "Кафе", parent_unit_id: 1, parent_group_key: "lead" },
];
const items = [
  { id: 11, name: "Руководитель", unit_id: 1, group_key: "lead" },
  { id: 12, name: "Аналитик", unit_id: 1, group_key: "peer" },
  { id: 13, name: "Помощник", unit_id: 1, group_key: "assistant", parent_group_key: "lead" },
  { id: 21, name: "Кассир", unit_id: 2, group_key: "cashier" },
];

test("merging a whole group reassigns its branches and nested department to the target", () => {
  const change = moveHierarchy(units, items, "position|11", "equal|1|peer");
  assert.equal(change.items[0].group_key, "peer");
  assert.equal(change.items[2].parent_group_key, "peer");
  assert.equal(change.units[1].parent_group_key, "peer");
  assert.equal(change.units[1].parent_unit_id, 1);
  assert.equal(change.items[3], items[3]);
  assert.equal(units[1].parent_group_key, "lead");
  assert.equal(items[2].parent_group_key, "lead");
});

test("splitting a peer into a child branch leaves the other peer and its children in place", () => {
  const peers = items.map((item) => (item.id === 12 ? { ...item, group_key: "lead" } : item));
  const change = moveHierarchy(units, peers, "position|12", "child|1|lead");
  assert.equal(change.items[1].parent_group_key, "lead");
  assert.notEqual(change.items[1].group_key, "lead");
  assert.equal(change.items[0].group_key, "lead");
  assert.equal(change.items[2].parent_group_key, "lead");
  assert.equal(change.units, units);
});

test("cross-department moves and cycles are rejected, dropping on the same group does nothing", () => {
  for (const [source, target] of [
    ["position|11", "child|2|cashier"],
    ["position|11", "child|1|assistant"],
    ["position|11", "equal|1|assistant"],
    ["department|1", "child|2|cashier"],
  ]) {
    assert.ok(moveHierarchy(units, items, source, target)?.error);
  }
  assert.equal(moveHierarchy(units, items, "position|11", "equal|1|lead"), null);
});

test("departments can move to the global root and then under another group", () => {
  const detached = moveHierarchy(units, items, "department|2", "department-root");
  assert.equal(detached.units[1].parent_unit_id, null);
  const nested = moveHierarchy(detached.units, items, "department|2", "equal|1|peer");
  assert.equal(nested.units[1].parent_unit_id, 1);
  assert.equal(nested.units[1].parent_group_key, "peer");
  assert.equal(nested.items, items);
});

test("collapsed descendants are searchable and their measured sizes determine expanded spacing", () => {
  const graph = buildHierarchyGraph(units, items);
  const [match] = searchHierarchy(graph, " касСир ");
  assert.equal(match.itemId, 21);
  const ancestors = ancestorIds(graph, match.nodeId);
  assert.deepEqual(ancestors, ["department|2", "group|1|lead", "department|1", "root"]);
  assert.equal(graph.nodes.find((node) => node.id === "group|1|lead").data.descendantCount, 2);
  assert.equal(graph.nodes.find((node) => node.id === "department|1").data.descendantCount, 4);

  const collapsed = layoutHierarchyGraph(graph, new Set(["group|1|lead"]));
  assert.ok(!collapsed.nodes.some((node) => node.id === match.nodeId));
  assert.ok(!collapsed.edges.some((edge) => edge.target === "department|2"));
  const sizes = new Map([["department|1", { width: 290, height: 330 }]]);
  const expanded = layoutHierarchyGraph(graph, new Set(), sizes);
  assert.deepEqual(expanded.nodes.find((node) => node.id === "department|1").measured, {
    width: 290,
    height: 330,
  });
  assert.equal(expanded.nodes.find((node) => node.id === "root").measured, undefined);
  const positions = new Map(expanded.nodes.map((node) => [node.id, node.position]));
  assert.ok(positions.get("group|1|lead").y >= positions.get("department|1").y + 330);
  assert.equal(expanded.edges.length, expanded.nodes.length - 1);
});

test("legacy levels and positions without a department retain identity and grouping", () => {
  const positions = [
    { id: 1, name: "Старший", unit_id: null, level: 0 },
    { id: 2, name: "Младший", unit_id: null, level: 1 },
  ];
  const graph = buildHierarchyGraph([], positions);
  const [match] = searchHierarchy(graph, "Младший");
  assert.deepEqual(ancestorIds(graph, match.nodeId), [
    "group|without_unit|legacy_level_0",
    "department|without_unit",
    "root",
  ]);
  assert.equal(moveHierarchy([], positions, "department|without_unit", "department-root"), null);
});

test("horizontal sibling order follows group_sort even when input order differs", () => {
  const positions = [3, 1, 2].map((id) => ({
    id,
    unit_id: 1,
    name: String(id),
    group_key: String(id),
    group_sort: id,
  }));
  const graph = buildHierarchyGraph([{ id: 1, name: "Офис" }], positions);
  const { nodes } = layoutHierarchyGraph(graph);
  const fromLeft = nodes
    .filter((node) => node.type === "positionGroup")
    .sort((a, b) => a.position.x - b.position.x);
  assert.deepEqual(
    fromLeft.map((node) => node.data.groupKey),
    ["1", "2", "3"],
  );
});
