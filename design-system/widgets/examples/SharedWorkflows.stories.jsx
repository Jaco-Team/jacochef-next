import { useId, useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import {
  JacoAlert,
  JacoAutocomplete,
  JacoButton,
  JacoCheckboxField,
  JacoModal,
  JacoTextInput,
  useJacoConfirm,
} from "@/design-system/shared/ui";

const initialRows = [
  { id: 1, name: "Первая запись", active: true },
  { id: 2, name: "Вторая запись", active: false },
  { id: 3, name: "Третья запись", active: true },
];
const statuses = [
  { id: "all", name: "Все" },
  { id: "active", name: "Активные" },
];

export default {
  title: "Chef Design System/Examples/Общие сценарии",
  parameters: {
    docs: {
      description: {
        component:
          "Композиции готовых компонентов из @/design-system/shared/ui: фильтры и список, редактирование, подтверждение и обратная связь. Подходят для административных списков Chef. Это учебные локальные данные, не контракт API модуля; сервер и вход не нужны. Состояние сбрасывается при повторном открытии истории.",
      },
    },
  },
};

function Canvas({ children }) {
  return (
    <Box sx={{ p: 3, maxWidth: 960 }}>
      <Stack spacing={2}>{children}</Stack>
    </Box>
  );
}

export function FiltersAndList() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(statuses[0]);
  const [applied, setApplied] = useState({ query: "", active: false });
  const rows = initialRows.filter(
    (row) =>
      row.name.toLowerCase().includes(applied.query.toLowerCase()) &&
      (!applied.active || row.active),
  );
  const reset = () => {
    setQuery("");
    setStatus(statuses[0]);
    setApplied({ query: "", active: false });
  };
  return (
    <Canvas>
      <Typography variant="h6">Список с фильтрами</Typography>
      <Stack
        component="form"
        spacing={2}
        onSubmit={(event) => {
          event.preventDefault();
          setApplied({ query: query.trim(), active: status.id === "active" });
        }}
      >
        <JacoTextInput
          label="Название"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <JacoAutocomplete
          label="Состояние"
          options={statuses}
          value={status}
          disableClearable
          onChange={(_, value) => setStatus(value)}
        />
        <Stack
          direction="row"
          spacing={1}
        >
          <JacoButton
            type="button"
            tone="secondary"
            onClick={reset}
          >
            Сбросить
          </JacoButton>
          <JacoButton type="submit">Применить</JacoButton>
        </Stack>
      </Stack>
      <Typography aria-live="polite">Найдено: {rows.length}</Typography>
      {rows.length ? (
        rows.map((row) => (
          <Typography key={row.id}>
            {row.name} · {row.active ? "Активна" : "Неактивна"}
          </Typography>
        ))
      ) : (
        <JacoAlert severity="info">Записей нет. Измените или сбросьте фильтры.</JacoAlert>
      )}
    </Canvas>
  );
}
FiltersAndList.parameters = {
  docs: {
    description: {
      story:
        "Для списков Chef с явным применением фильтров: ввод и выбор не меняют результат до «Применить» или Enter. «Сбросить» очищает фильтры и восстанавливает список. Введите отсутствующее название для пустого результата.",
    },
  },
};

export function EditRecord() {
  const formId = useId();
  const [record, setRecord] = useState(initialRows[0]);
  const [draft, setDraft] = useState(record);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const invalid = !draft.name.trim();
  const close = () => setOpen(false);
  const save = (event) => {
    event.preventDefault();
    setAttempted(true);
    if (invalid) return;
    setRecord({ ...draft, name: draft.name.trim() });
    close();
    setSaved(true);
  };
  return (
    <Canvas>
      <Typography variant="h6">Редактирование записи</Typography>
      <Typography>
        {record.name} · {record.active ? "Активна" : "Неактивна"}
      </Typography>
      <JacoButton
        onClick={() => {
          setDraft({ ...record });
          setAttempted(false);
          setSaved(false);
          setOpen(true);
        }}
      >
        Редактировать
      </JacoButton>
      {saved ? <JacoAlert severity="success">Изменения сохранены в примере.</JacoAlert> : null}
      <JacoModal
        open={open}
        onClose={close}
        title="Редактирование записи"
        maxWidth="sm"
        mobileCloseLabel="Закрыть редактирование"
        actions={
          <>
            <JacoButton
              tone="secondary"
              onClick={close}
            >
              Отмена
            </JacoButton>
            <JacoButton
              type="submit"
              form={formId}
            >
              Сохранить
            </JacoButton>
          </>
        }
      >
        <Stack
          id={formId}
          component="form"
          spacing={2}
          onSubmit={save}
        >
          <JacoTextInput
            label="Название"
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            error={attempted && invalid}
            helperText={attempted && invalid ? "Введите название для примера." : undefined}
          />
          <JacoCheckboxField
            label="Активна"
            checked={draft.active}
            onChange={(event) => setDraft({ ...draft, active: event.target.checked })}
          />
        </Stack>
      </JacoModal>
    </Canvas>
  );
}
EditRecord.parameters = {
  docs: {
    description: {
      story:
        "Для редактирования из списка: форма получает отдельный черновик. Сохранение обновляет запись, отмена, крестик и закрытие окна отбрасывают изменения. Пустое название показывает учебную проверку; реальные правила задаёт модуль. На телефоне существующий JacoModal открывается нижней панелью. Проверьте Enter, отмену и повторное открытие.",
    },
  },
};

export function ConfirmationAndFeedback() {
  const [rows, setRows] = useState(initialRows);
  const [notice, setNotice] = useState("");
  const { confirm, ConfirmDialog } = useJacoConfirm();
  const remove = async (row) => {
    const accepted = await confirm({
      title: "Удаление записи",
      message: `Удалить «${row.name}»?`,
      cancelLabel: "Отмена",
      confirmLabel: "Удалить",
      cancelTone: "secondary",
      confirmTone: "danger",
    });
    if (!accepted) return;
    setRows((current) => current.filter((item) => item.id !== row.id));
    setNotice(`Удалена запись «${row.name}».`);
  };
  return (
    <Canvas>
      <Typography variant="h6">Подтверждение и обратная связь</Typography>
      {rows.map((row) => (
        <Stack
          key={row.id}
          direction="row"
          spacing={2}
          alignItems="center"
        >
          <Typography>{row.name}</Typography>
          <JacoButton
            tone="danger"
            onClick={() => remove(row)}
          >
            Удалить
          </JacoButton>
        </Stack>
      ))}
      {!rows.length ? <Typography>Список пуст.</Typography> : null}
      <JacoButton
        tone="secondary"
        onClick={() => {
          setRows(initialRows);
          setNotice("");
        }}
      >
        Восстановить пример
      </JacoButton>
      <JacoAlert
        isOpen={Boolean(notice)}
        status
        text={notice}
        onClose={() => setNotice("")}
      />
      <ConfirmDialog />
    </Canvas>
  );
}
ConfirmationAndFeedback.parameters = {
  docs: {
    description: {
      story:
        "Для действий с последствиями: useJacoConfirm возвращает решение пользователя, изменение выполняется только после подтверждения. Отмена и закрытие сохраняют запись; после удаления JacoAlert сообщает результат. Все изменения локальные и обратимы кнопкой восстановления. На реальном экране уведомление показывают после ответа API.",
    },
  },
};
