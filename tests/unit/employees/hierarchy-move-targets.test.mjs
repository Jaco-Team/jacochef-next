import assert from "node:assert/strict";
import test from "node:test";
import { hierarchyMoveActions } from "../../../components/employees/employeeHierarchyMoveTargets.mjs";
import { moveHierarchy } from "../../../components/employees/employeeHierarchyMoves.mjs";

const units = [
  { id: 1, name: "Офис" },
  { id: 2, name: "Кафе", parent_unit_id: 1, parent_group_key: "lead" },
  { id: 3, name: "Офис" },
  { id: 4, name: "Новый" },
];
const items = [
  { id: 1, name: "Директор", unit_id: 1, group_key: "lead" },
  { id: 2, name: "Управляющий", unit_id: 1, group_key: "manager", parent_group_key: "lead" },
  { id: 3, name: "Оператор", unit_id: 1, group_key: "operator", parent_group_key: "manager" },
  { id: 4, name: "Директор", unit_id: 2, group_key: "lead" },
  { id: 5, name: "Директор", unit_id: 3, group_key: "lead" },
  { id: 6, name: "Инженер", unit_id: null, level: 0 },
  { id: 7, name: "Стажёр", unit_id: null, level: 0 },
];

function destinations(sourceId, positions = items) {
  return hierarchyMoveActions(sourceId, units, positions).flatMap(
    (action) => action.targets?.map((target) => target.id) ?? [action.destination],
  );
}

test("all dialog destinations apply an actual valid move to the full hierarchy", () => {
  const sources = [
    ...items.map((item) => `position|${item.id}`),
    ...units.map((unit) => `department|${unit.id}`),
  ];
  for (const source of sources) {
    for (const target of destinations(source)) {
      const result = moveHierarchy(units, items, source, target);
      assert.ok(result?.items && result?.units, `${source} to ${target}`);
    }
  }
});

test("whole branches omit cycles, current parent, equal peers in other departments and redundant root", () => {
  assert.deepEqual(destinations("position|2").sort(), ["equal|1|lead", "root|1"]);
  assert.deepEqual(destinations("position|1"), []);
  assert.deepEqual(destinations("department|without_unit"), []);
  assert.ok(!destinations("department|1").some((id) => id.startsWith("child|2|")));
  assert.ok(!destinations("department|2").includes("child|1|lead"));
});

test("one peer can be split out under its own group or at its current parent's level", () => {
  const peers = [
    ...items,
    { id: 8, name: "Аналитик", unit_id: 1, group_key: "manager", parent_group_key: "lead" },
  ];
  const ids = destinations("position|2", peers);
  assert.ok(ids.includes("child|1|manager"));
  assert.ok(ids.includes("child|1|lead"));
  assert.ok(ids.includes("equal|1|operator"));
  assert.ok(ids.includes("root|1"));
  assert.ok(!ids.includes("equal|1|manager"));
  assert.deepEqual(destinations("position|6").sort(), [
    "child|without_unit|legacy_level_0",
    "root|without_unit",
  ]);
});

test("moving an empty department offers distinctly named targets even for identical unit, group and position names", () => {
  const actions = hierarchyMoveActions("department|4", units, items);
  const choices = actions.find((option) => option.id === "child").targets;
  const directors = choices.filter((choice) => choice.name.includes("Офис · Директор"));
  assert.deepEqual(directors.map((choice) => choice.id).sort(), ["child|1|lead", "child|3|lead"]);
  assert.notEqual(directors[0].name, directors[1].name);
  assert.ok(!choices.some((choice) => choice.id.includes("without_unit")));
});
