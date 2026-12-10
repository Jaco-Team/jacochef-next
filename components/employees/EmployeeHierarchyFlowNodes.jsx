import { createContext, useContext } from "react";
import { Handle, Position } from "@xyflow/react";
import AccountTreeOutlinedIcon from "@mui/icons-material/AccountTreeOutlined";
import CorporateFareOutlinedIcon from "@mui/icons-material/CorporateFareOutlined";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import DriveFileMoveOutlinedIcon from "@mui/icons-material/DriveFileMoveOutlined";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import styles from "./EmployeeHierarchyFlow.module.css";

export const FlowActions = createContext(null);

const positionPlural = new Intl.PluralRules("ru");
const positionForms = {
  one: "должность",
  few: "должности",
  many: "должностей",
  other: "должности",
};

function Ports({ root = false }) {
  return (
    <>
      {!root && (
        <Handle
          type="target"
          position={Position.Top}
          className={styles.port}
        />
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        className={styles.port}
      />
    </>
  );
}

function Grip({ source, name }) {
  const { disabled, start } = useContext(FlowActions);
  if (disabled) return null;
  const label = `Перетащить: ${name}`;
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      title={label}
      className={`${styles.grip} nodrag nopan`}
      onPointerDown={(event) => start(event, source, name)}
    >
      <DragIndicatorIcon fontSize="small" />
    </button>
  );
}

function MoveAction({ source, name }) {
  const { disabled, requestMove } = useContext(FlowActions);
  if (disabled) return null;
  const label = `Переместить: ${name}`;
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      title={label}
      className={`${styles.move} nodrag nopan`}
      onClick={() => requestMove(source, name)}
    >
      <DriveFileMoveOutlinedIcon fontSize="small" />
      <span className={styles.moveText}>Переместить</span>
    </button>
  );
}

function BranchToggle({ id, data, department = false }) {
  const { collapsed, toggle } = useContext(FlowActions);
  if (!data.hasChildren) return null;
  const hidden = collapsed.has(id);
  const label = hidden ? "Раскрыть ветку" : "Свернуть ветку";
  const count = data.descendantCount;
  const positions = `${count} ${positionForms[positionPlural.select(count)]}`;
  const countLabel = department ? positions : `${positions} ниже`;
  const description = department
    ? `В этом отделе и вложенных отделах: ${positions}`
    : `Нижестоящих должностей во всех дочерних ветках: ${count}`;
  return (
    <button
      type="button"
      className={`${styles.toggle} nodrag nopan`}
      aria-expanded={!hidden}
      aria-label={label}
      aria-description={count ? description : undefined}
      title={count ? `${description}. ${label}` : label}
      onClick={() => toggle(id)}
    >
      <span>{count ? countLabel : label}</span>
      {hidden ? <ExpandMoreIcon fontSize="small" /> : <ExpandLessIcon fontSize="small" />}
    </button>
  );
}

function RootNode() {
  const { active, over } = useContext(FlowActions);
  const returningDepartment = active?.source.startsWith("department|");
  return (
    <div
      className={styles.root}
      data-hierarchy-drop="department-root"
      data-over={over === "department-root"}
      title="Виртуальный корневой узел"
    >
      <Ports root />
      <AccountTreeOutlinedIcon fontSize="small" />
      <strong>Высший уровень</strong>
      {returningDepartment && <span className={styles.hint}>Вернуть отдел на высший уровень</span>}
    </div>
  );
}

function DepartmentNode({ id, data }) {
  const { active, over, match } = useContext(FlowActions);
  const target = `root|${data.unitKey}`;
  const draggingPosition = active?.source.startsWith("position|");
  const source = data.unitKey === "without_unit" ? null : `department|${data.unitKey}`;
  return (
    <div
      className={styles.department}
      data-hierarchy-node={id}
      data-match={match?.nodeId === id}
    >
      <Ports />
      <div
        className={styles.departmentBody}
        data-hierarchy-drop={target}
        data-over={over === target && draggingPosition}
      >
        {source && (
          <Grip
            source={source}
            name={data.name}
          />
        )}
        <div className={styles.departmentTitle}>
          <span className={styles.kind}>
            <CorporateFareOutlinedIcon fontSize="inherit" />
            Отдел
          </span>
          <strong>{data.name}</strong>
        </div>
        {source && (
          <MoveAction
            source={source}
            name={data.name}
          />
        )}
        {draggingPosition && <span className={styles.hint}>На верхний уровень отдела</span>}
      </div>
      <BranchToggle
        id={id}
        data={data}
        department
      />
    </div>
  );
}

function GroupNode({ id, data }) {
  const { active, over, match, onPositionClick } = useContext(FlowActions);
  const groupTarget = `equal|${data.unitKey}|${data.groupKey}`;
  const childTarget = `child|${data.unitKey}|${data.groupKey}`;
  const draggingUnit = active?.source.startsWith("department|");
  const multiple = data.members.length > 1;
  return (
    <div
      className={styles.group}
      data-hierarchy-node={id}
      data-peers={multiple}
    >
      <Ports />
      <div
        className={styles.groupBody}
        data-hierarchy-drop={groupTarget}
        data-over={over === groupTarget}
      >
        {multiple && (
          <span className={styles.levelLabel}>
            <LayersOutlinedIcon fontSize="inherit" />
            Один уровень
          </span>
        )}
        {active && (
          <span className={styles.hint}>
            {draggingUnit ? "Вложить отдел под группу" : "Добавить на один уровень"}
          </span>
        )}
        <div
          className={styles.members}
          style={{ "--columns": Math.min(3, data.members.length) }}
        >
          {data.members.map((item) => {
            const source = `position|${item.id}`;
            return (
              <div
                className={styles.position}
                key={item.id}
                data-hierarchy-position={item.id}
                data-match={match?.itemId != null && String(match.itemId) === String(item.id)}
              >
                <Grip
                  source={source}
                  name={item.name}
                />
                <button
                  type="button"
                  className={`${styles.openPosition} nodrag nopan`}
                  title={`Открыть карточку: ${item.name}`}
                  onClick={() => onPositionClick?.(item)}
                >
                  {item.name}
                </button>
                <MoveAction
                  source={source}
                  name={item.name}
                />
              </div>
            );
          })}
        </div>
      </div>
      <BranchToggle
        id={id}
        data={data}
      />
      <div
        className={styles.childTarget}
        data-active={Boolean(active)}
        data-hierarchy-drop={childTarget}
        data-over={over === childTarget}
      >
        {draggingUnit ? "Вложить отдел" : "Новая дочерняя ветка"}
      </div>
    </div>
  );
}

export const hierarchyNodeTypes = {
  root: RootNode,
  department: DepartmentNode,
  positionGroup: GroupNode,
};
