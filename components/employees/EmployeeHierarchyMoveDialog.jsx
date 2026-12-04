import { useMemo, useState } from "react";
import { Stack, Typography } from "@mui/material";
import {
  JacoAutocomplete,
  JacoButton,
  JacoResponsiveModalShell,
  JacoSelect,
} from "@/design-system/shared/ui";
import { hierarchyMoveActions } from "./employeeHierarchyMoveTargets.mjs";

export default function EmployeeHierarchyMoveDialog({ source, units, items, onClose, onMove }) {
  const actions = useMemo(
    () => hierarchyMoveActions(source?.id, units, items),
    [source?.id, units, items],
  );
  const [actionId, setActionId] = useState(null);
  const [targetId, setTargetId] = useState(null);
  if (!source) return null;

  const action = actions.find((option) => option.id === actionId) || actions[0];
  const target = action?.targets?.find((option) => option.id === targetId) || null;
  const destination = action?.destination ?? target?.id;
  const department = source.id.startsWith("department|");

  return (
    <JacoResponsiveModalShell
      open
      onClose={onClose}
      title={department ? "Переместить отдел" : "Переместить должность"}
      maxWidth="sm"
      actions={
        <>
          <JacoButton
            tone="secondary"
            onClick={onClose}
          >
            {action ? "Отмена" : "Закрыть"}
          </JacoButton>
          {action && (
            <JacoButton
              disabled={!destination}
              onClick={() => {
                if (destination && onMove(source.id, destination)) onClose();
              }}
            >
              Переместить
            </JacoButton>
          )}
        </>
      }
    >
      <Stack spacing={2}>
        <Typography sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{source.name}</Typography>
        {action ? (
          <JacoSelect
            label="Действие"
            options={actions}
            allowNone={false}
            value={action.id}
            onChange={(event) => {
              setActionId(event.target.value);
              setTargetId(null);
            }}
          />
        ) : (
          <Typography color="text.secondary">Нет доступных вариантов перемещения.</Typography>
        )}
        {action?.targets && (
          <JacoAutocomplete
            key={action.id}
            label="Целевая группа"
            placeholder="Найти по названию отдела или должности"
            options={action.targets}
            value={target}
            onChange={(_, option) => setTargetId(option?.id ?? null)}
            isOptionEqualToValue={(option, selected) => option.id === selected.id}
            autoHighlight
            openOnFocus
            noOptionsText="Группы не найдены"
            slotProps={{ popper: { allowAdaptivePlacement: true } }}
          />
        )}
      </Stack>
    </JacoResponsiveModalShell>
  );
}
