export const unitKeyOf = (unitId) =>
  unitId === null || unitId === undefined ? "without_unit" : String(unitId);

const createGroupKey = () =>
  `group_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

const sortMembers = (members) =>
  [...members].sort(
    (left, right) =>
      Number(left.sort ?? 0) - Number(right.sort ?? 0) ||
      String(left.name ?? "").localeCompare(String(right.name ?? ""), "ru"),
  );

export const itemGroupKey = (item) =>
  String(item.group_key || `legacy_level_${Number(item.level ?? 0)}`);

const itemParentGroupKey = (item) => {
  if (Object.prototype.hasOwnProperty.call(item, "parent_group_key")) {
    return item.parent_group_key ? String(item.parent_group_key) : null;
  }

  const level = Number(item.level ?? 0);
  return level > 0 ? `legacy_level_${level - 1}` : null;
};

const unitParentGroupKey = (unit) =>
  unit?.parent_group_key ? String(unit.parent_group_key) : null;

const unitParentUnitKey = (unit) =>
  unit?.parent_unit_id === null || unit?.parent_unit_id === undefined
    ? null
    : unitKeyOf(unit.parent_unit_id);

export const groupNodeKey = (unitKey, groupKey) => `${unitKey}|${groupKey}`;

export function buildGroupModel(items) {
  const groups = new Map();

  items.forEach((item) => {
    const key = itemGroupKey(item);

    if (!groups.has(key)) {
      groups.set(key, {
        key,
        parentKey: itemParentGroupKey(item),
        sort: Number(item.group_sort ?? 0),
        members: [],
      });
    }

    groups.get(key).members.push(item);
  });

  groups.forEach((group) => {
    group.members = sortMembers(group.members);
    if (group.parentKey && !groups.has(group.parentKey)) group.parentKey = null;
  });

  const children = new Map();

  groups.forEach((group) => {
    const parentKey = group.parentKey;
    if (!children.has(parentKey)) children.set(parentKey, []);
    children.get(parentKey).push(group);
  });

  children.forEach((groupItems) => {
    groupItems.sort(
      (left, right) =>
        left.sort - right.sort ||
        String(left.members[0]?.name ?? "").localeCompare(
          String(right.members[0]?.name ?? ""),
          "ru",
        ),
    );
  });

  return { groups, children, roots: children.get(null) || [] };
}

export function buildDepartmentForest(units, items, makeGroupModel = buildGroupModel) {
  const options = units.map((unit) => ({
    id: Number(unit.id),
    name: unit.name,
    sort: Number(unit.sort ?? 0),
    parentUnitKey: unitParentUnitKey(unit),
    parentGroupKey: unitParentGroupKey(unit),
  }));
  const hasUnassigned = items.some((item) => item.unit_id === null || item.unit_id === undefined);

  if (hasUnassigned) {
    options.push({
      id: null,
      name: "Без отдела",
      sort: Number.MAX_SAFE_INTEGER,
      parentUnitKey: null,
      parentGroupKey: null,
    });
  }

  const departments = options
    .sort(
      (left, right) =>
        left.sort - right.sort || String(left.name).localeCompare(String(right.name), "ru"),
    )
    .map((unit) => {
      const unitKey = unitKeyOf(unit.id);
      const departmentItems = items.filter((item) => unitKeyOf(item.unit_id) === unitKey);
      const model = makeGroupModel(departmentItems);

      return {
        ...unit,
        unitKey,
        items: departmentItems,
        model,
        totalPositionCount: departmentItems.length,
      };
    });
  const byUnitKey = new Map(departments.map((department) => [department.unitKey, department]));
  const nestedByParent = new Map();
  const rootDepartments = [];

  departments.forEach((department) => {
    const visitedUnits = new Set([department.unitKey]);
    let ancestor = department.parentUnitKey ? byUnitKey.get(department.parentUnitKey) : null;
    let hasCycle = false;

    while (ancestor) {
      if (visitedUnits.has(ancestor.unitKey)) {
        hasCycle = true;
        break;
      }

      visitedUnits.add(ancestor.unitKey);
      ancestor = ancestor.parentUnitKey ? byUnitKey.get(ancestor.parentUnitKey) : null;
    }

    const parentDepartment = department.parentUnitKey
      ? byUnitKey.get(department.parentUnitKey)
      : null;
    const parentGroupExists = parentDepartment?.model.groups.has(department.parentGroupKey);

    if (
      hasCycle ||
      !parentDepartment ||
      !parentGroupExists ||
      parentDepartment.unitKey === department.unitKey
    ) {
      rootDepartments.push(department);
      return;
    }

    const parentNodeKey = groupNodeKey(parentDepartment.unitKey, department.parentGroupKey);
    if (!nestedByParent.has(parentNodeKey)) nestedByParent.set(parentNodeKey, []);
    nestedByParent.get(parentNodeKey).push(department);
  });

  nestedByParent.forEach((nestedDepartments) => {
    nestedDepartments.sort(
      (left, right) =>
        left.sort - right.sort || String(left.name).localeCompare(String(right.name), "ru"),
    );
  });

  return { departments, byUnitKey, nestedByParent, rootDepartments };
}

export const descendantGroupKeys = (model, groupKey) => {
  const descendants = new Set();
  const queue = [...(model.children.get(groupKey) || [])];

  while (queue.length) {
    const group = queue.shift();
    if (descendants.has(group.key)) continue;

    descendants.add(group.key);
    queue.push(...(model.children.get(group.key) || []));
  }

  return descendants;
};

const normalizeOrdering = (items) => {
  const model = buildGroupModel(items);
  const groupSorts = new Map();

  model.children.forEach((groups) => {
    groups.forEach((group, index) => groupSorts.set(group.key, index));
  });

  const memberSorts = new Map();
  model.groups.forEach((group) => {
    group.members.forEach((member, index) => memberSorts.set(Number(member.id), index));
  });

  return items.map((item) => ({
    ...item,
    group_sort: groupSorts.get(itemGroupKey(item)) ?? 0,
    sort: memberSorts.get(Number(item.id)) ?? 0,
  }));
};

// Одна проверка для назначения связей на схеме и выбора доступных целей в диалоге.
export function isCyclicGroupMove(sourceGroup, descendants, targetType, targetKey) {
  if (sourceGroup.members.length !== 1 || targetType === "root") return false;
  return descendants.has(targetKey) || (targetType === "child" && targetKey === sourceGroup.key);
}

const moveItem = (items, itemId, targetType, targetKey) => {
  const model = buildGroupModel(items);
  const numericId = Number(itemId);
  const sourceItem = items.find((item) => Number(item.id) === numericId);

  if (!sourceItem) return { items };

  const sourceKey = itemGroupKey(sourceItem);
  const sourceGroup = model.groups.get(sourceKey);
  const sourceIsWholeGroup = sourceGroup.members.length === 1;
  if (
    isCyclicGroupMove(sourceGroup, descendantGroupKeys(model, sourceKey), targetType, targetKey)
  ) {
    const error =
      targetType === "equal"
        ? "Нельзя объединить группу с одной из её дочерних веток"
        : "Нельзя переместить ветку внутрь самой себя";
    return { items, error };
  }

  if (targetType === "equal") {
    const targetGroup = model.groups.get(targetKey);

    if (!targetGroup || targetKey === sourceKey) return { items };
    const targetSort = targetGroup.members.length;
    const nextItems = items.map((item) => {
      if (Number(item.id) === numericId) {
        return {
          ...item,
          group_key: targetKey,
          parent_group_key: targetGroup.parentKey,
          group_sort: targetGroup.sort,
          sort: targetSort,
        };
      }

      if (sourceIsWholeGroup && itemParentGroupKey(item) === sourceKey) {
        return { ...item, parent_group_key: targetKey };
      }

      return item;
    });

    return {
      items: normalizeOrdering(nextItems),
      groupReplacement: sourceIsWholeGroup ? { from: sourceKey, to: targetKey } : null,
    };
  }

  if (targetType === "child" && !model.groups.has(targetKey)) return { items };

  const parentKey = targetType === "root" ? null : targetKey;

  if (sourceIsWholeGroup) {
    const siblings = model.children.get(parentKey) || [];
    const nextItems = items.map((item) =>
      itemGroupKey(item) === sourceKey
        ? {
            ...item,
            parent_group_key: parentKey,
            group_sort: siblings.length,
          }
        : item,
    );

    return { items: normalizeOrdering(nextItems) };
  }

  const newGroupKey = createGroupKey();
  const siblings = model.children.get(parentKey) || [];
  const nextItems = items.map((item) =>
    Number(item.id) === numericId
      ? {
          ...item,
          group_key: newGroupKey,
          parent_group_key: parentKey,
          group_sort: siblings.length,
          sort: 0,
        }
      : item,
  );

  return { items: normalizeOrdering(nextItems) };
};

export function isDepartmentInSubtree(byKey, sourceUnitKey, targetUnitKey) {
  const visited = new Set();
  let unitKey = targetUnitKey;
  while (unitKey !== null && byKey.has(unitKey) && !visited.has(unitKey)) {
    if (unitKey === sourceUnitKey) return true;
    visited.add(unitKey);
    unitKey = unitParentUnitKey(byKey.get(unitKey));
  }
  return false;
}

function moveDepartment(units, items, sourceUnitKey, targetType, targetUnitKey, targetKey) {
  const byKey = new Map(units.map((unit) => [unitKeyOf(unit.id), unit]));
  const source = byKey.get(sourceUnitKey);
  if (!source) return null;

  let parentUnitId = null;
  let parentGroupKey = null;
  if (targetType !== "department-root") {
    if (targetType !== "child" && targetType !== "equal") return null;
    const target = byKey.get(targetUnitKey);
    if (!target) return null;

    if (isDepartmentInSubtree(byKey, sourceUnitKey, targetUnitKey)) {
      return { error: "Отдел нельзя переместить внутрь собственного поддерева" };
    }
    const groupExists = items.some(
      (item) => unitKeyOf(item.unit_id) === targetUnitKey && itemGroupKey(item) === targetKey,
    );
    if (!groupExists) return { error: "Родительская группа отдела не найдена" };

    parentUnitId = Number(target.id);
    parentGroupKey = targetKey;
  }

  const parentKey = parentUnitId === null ? null : unitKeyOf(parentUnitId);
  if (unitParentUnitKey(source) === parentKey && unitParentGroupKey(source) === parentGroupKey) {
    return null;
  }

  const sort = units.filter(
    (unit) =>
      unit !== source &&
      unitParentUnitKey(unit) === parentKey &&
      unitParentGroupKey(unit) === parentGroupKey,
  ).length;

  return {
    items,
    units: units.map((unit) =>
      unit === source
        ? { ...unit, parent_unit_id: parentUnitId, parent_group_key: parentGroupKey, sort }
        : unit,
    ),
  };
}

export function moveHierarchy(units, items, activeId, overId) {
  if (!overId) return null;
  const [sourceType, sourceValue] = String(activeId).split("|");
  const [targetType, targetUnitKey, ...groupParts] = String(overId).split("|");
  const targetKey = groupParts.join("|");

  if (sourceType === "department") {
    return moveDepartment(units, items, sourceValue, targetType, targetUnitKey, targetKey);
  }
  if (sourceType !== "position" || !["equal", "child", "root"].includes(targetType)) return null;

  const itemId = Number(sourceValue);
  const source = items.find((item) => Number(item.id) === itemId);
  if (!source) return null;

  const sourceUnitKey = unitKeyOf(source.unit_id);
  if (sourceUnitKey !== targetUnitKey)
    return { error: "Должность нельзя переносить в другой отдел" };

  const departmentItems = items.filter((item) => unitKeyOf(item.unit_id) === sourceUnitKey);
  const result = moveItem(departmentItems, itemId, targetType, targetKey);
  if (result.error) return { error: result.error };

  const changed = result.items.some((item, index) => {
    const previous = departmentItems[index];
    return (
      itemGroupKey(item) !== itemGroupKey(previous) ||
      itemParentGroupKey(item) !== itemParentGroupKey(previous) ||
      Number(item.group_sort ?? 0) !== Number(previous.group_sort ?? 0) ||
      Number(item.sort ?? 0) !== Number(previous.sort ?? 0)
    );
  });
  if (!changed) return null;

  const updated = new Map(result.items.map((item) => [Number(item.id), item]));
  const replacement = result.groupReplacement;
  return {
    items: items.map((item) => updated.get(Number(item.id)) || item),
    units: replacement
      ? units.map((unit) =>
          unitParentUnitKey(unit) === sourceUnitKey && unitParentGroupKey(unit) === replacement.from
            ? { ...unit, parent_group_key: replacement.to }
            : unit,
        )
      : units,
  };
}
