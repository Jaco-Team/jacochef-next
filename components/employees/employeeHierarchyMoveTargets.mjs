import {
  buildDepartmentForest,
  descendantGroupKeys,
  isCyclicGroupMove,
  isDepartmentInSubtree,
  itemGroupKey,
  unitKeyOf,
} from "./employeeHierarchyMoves.mjs";

function groupChoices(departments) {
  const choices = [];
  const nameCounts = new Map();
  for (const department of departments) {
    for (const group of department.model.groups.values()) {
      const names = group.members.map((member) => member.name).join(", ");
      const name = `${department.name} · ${names}`;
      choices.push({ group, unitKey: department.unitKey, name });
      nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
    }
  }
  for (const choice of choices) {
    if (nameCounts.get(choice.name) > 1) {
      choice.name += ` (№${choice.group.members.map((item) => item.id).join(", ")})`;
    }
  }
  return choices.sort((left, right) =>
    left.name.localeCompare(right.name, "ru", { numeric: true }),
  );
}

function groupAction(id, name, choices) {
  const targets = choices.map(({ unitKey, group, name: label }) => ({
    id: `${id}|${unitKey}|${group.key}`,
    name: label,
  }));
  return { id, name, targets };
}

export function hierarchyMoveActions(sourceId, units, items) {
  const [type, sourceKey] = String(sourceId).split("|");
  const { departments, byUnitKey } = buildDepartmentForest(units, items);
  const actions = [];

  if (type === "department") {
    const source = byUnitKey.get(sourceKey);
    if (!source || source.id === null) return [];
    const unitRows = new Map(units.map((unit) => [unitKeyOf(unit.id), unit]));
    const otherDepartments = departments.filter(
      (department) =>
        department.id !== null && !isDepartmentInSubtree(unitRows, sourceKey, department.unitKey),
    );
    const choices = groupChoices(otherDepartments).filter(
      ({ unitKey, group }) =>
        unitKey !== source.parentUnitKey || group.key !== source.parentGroupKey,
    );
    if (choices.length)
      actions.push(groupAction("child", "Вложить под группу должностей", choices));
    if (source.parentUnitKey !== null) {
      actions.push({
        id: "root",
        name: "Вернуть на высший уровень",
        destination: "department-root",
      });
    }
    return actions;
  }

  if (type !== "position") return [];
  const source = items.find((item) => String(item.id) === sourceKey);
  if (!source) return [];
  const unitKey = unitKeyOf(source.unit_id);
  const department = byUnitKey.get(unitKey);
  if (!department) return [];
  const current = department.model.groups.get(itemGroupKey(source));
  const descendants = descendantGroupKeys(department.model, current.key);
  const wholeGroup = current.members.length === 1;
  const choices = groupChoices([department]);
  const peers = choices.filter(
    ({ group }) =>
      group.key !== current.key && !isCyclicGroupMove(current, descendants, "equal", group.key),
  );
  const parents = choices.filter(
    ({ group }) =>
      !(wholeGroup && group.key === current.parentKey) &&
      !isCyclicGroupMove(current, descendants, "child", group.key),
  );

  if (peers.length) actions.push(groupAction("equal", "Добавить на один уровень", peers));
  if (parents.length) actions.push(groupAction("child", "Создать дочернюю ветку", parents));
  if (!wholeGroup || current.parentKey !== null) {
    actions.push({
      id: "root",
      name: "На верхний уровень своего отдела",
      destination: `root|${unitKey}`,
    });
  }
  return actions;
}
