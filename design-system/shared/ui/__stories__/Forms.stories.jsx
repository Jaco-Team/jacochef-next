import { useState } from "react";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import { Box, Stack, Typography } from "@mui/material";
import dayjs from "dayjs";

import {
  JacoAutocomplete,
  JacoCityCafe,
  JacoDatePicker,
  JacoSearchField,
  JacoSelect,
  JacoTextInput,
  JacoTimePicker,
  JacoTimeRangePicker,
} from "@/design-system/shared/ui";

const meta = {
  title: "Chef Design System/Shared UI/Forms",
  parameters: {
    docs: {
      description: {
        component: `Импорт полей — \`@/design-system/shared/ui\`. Для управляемого поля передавайте значение и обработчик изменения.

- **\`JacoTextInput\`** — ввод текста или числа, например номера заказа в фильтре «Расширенных заказов». Учитывайте формат значения и состояния ошибки и блокировки.
- **\`JacoSearchField\`** — быстрый поиск в списке, например видов уборок. Используйте, когда нужна поисковая подсказка и очистка запроса.
- **\`JacoSelect\`** — выбор одного или нескольких значений из заданного списка. Примеры показывают пустой выбор, заблокированные пункты и массовый выбор.
- **\`JacoAutocomplete\`** — выбор с поиском, например должности в длинном справочнике. Используйте \`freeSolo\`, когда форма допускает значение вне списка.
- **\`JacoDatePicker\`** — выбор даты, например границ периода в отчётах. Передавайте ограничения \`minDate\` и \`maxDate\` в зависимых полях.
- **\`JacoTimePicker\` / \`JacoTimeRangePicker\`** — ввод одного времени или связанной пары начала и окончания в форме расписания.
- **\`JacoCityCafe\`** — связанный выбор города и кафе, например при настройке шаблона уборки. Сверяйте формат выбранных значений и ограничения доступных точек.`,
      },
    },
  },
};

export default meta;

const cafes = [
  { id: 1, name: "Самара, Ленинградская" },
  { id: 2, name: "Самара, Ново-Садовая" },
  { id: 3, name: "Тольятти, Центральная" },
];

function StorySurface({ children }) {
  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", p: { xs: 2, md: 4 } }}>
      <Stack
        spacing={2}
        sx={{ width: 520, maxWidth: "100%" }}
      >
        {children}
      </Stack>
    </Box>
  );
}

export function BasicFormControls() {
  const [text, setText] = useState("Иванов Иван");
  const [hours, setHours] = useState("8");
  const [search, setSearch] = useState("Иванов");
  const [cafe, setCafe] = useState("1");
  const [autocomplete, setAutocomplete] = useState(cafes[0]);
  const [date, setDate] = useState(dayjs("2026-08-31"));
  const [time, setTime] = useState("09:00");

  return (
    <StorySurface>
      <JacoTextInput
        label="Сотрудник"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <JacoTextInput
        label="Часы"
        type="number"
        value={hours}
        onChange={(event) => setHours(event.target.value)}
        inputProps={{ min: 0, max: 24 }}
      />
      <JacoSearchField
        label="Поиск"
        value={search}
        onValueChange={setSearch}
      />
      <JacoSelect
        label="Кафе"
        value={cafe}
        onChange={(event) => setCafe(event.target.value)}
        options={cafes}
        allowNone={false}
      />
      <JacoAutocomplete
        label="Кафе с поиском"
        value={autocomplete}
        onChange={(_event, value) => setAutocomplete(value)}
        options={cafes}
      />
      <JacoDatePicker
        label="Дата смены"
        value={date}
        onChange={(value) => setDate(value)}
        slots={{ openPickerIcon: CalendarMonthRoundedIcon }}
      />
      <JacoTimePicker
        label="Начало"
        value={time}
        onChange={(event) => setTime(event.target.value)}
      />
    </StorySurface>
  );
}

export function FormStates() {
  return (
    <StorySurface>
      <Typography sx={{ fontWeight: 700 }}>States</Typography>
      <JacoTextInput
        label="Ошибка"
        value="25"
        error
        helperText="Значение должно быть от 0 до 24"
      />
      <JacoTextInput
        label="Disabled"
        value="Недоступное поле"
        disabled
      />
      <JacoTextInput
        label="Комментарий"
        value="Нужна замена смены после 18:00"
        multiline
        minRows={3}
      />
      <JacoSelect
        label="Disabled select"
        value="1"
        options={cafes}
        disabled
        allowNone={false}
      />
      <JacoAutocomplete
        label="С поиском"
        placeholder="Введите кафе"
        options={cafes}
      />
    </StorySurface>
  );
}

export function FreeSoloSuggestions() {
  const [temperature, setTemperature] = useState("");

  return (
    <StorySurface>
      <JacoAutocomplete
        freeSolo
        selectAppearance
        forcePopupIcon
        clearOnBlur={false}
        options={["36,0", "36,6", "37,0"]}
        value={temperature || null}
        inputValue={temperature}
        onChange={(_event, value) => setTemperature(value ?? "")}
        onInputChange={(_event, value) => setTemperature(value)}
        label="Температура"
        placeholder="Введите или выберите"
      />
    </StorySurface>
  );
}

export function UnifiedSelectPopup() {
  const [month, setMonth] = useState("2026-09");

  return (
    <StorySurface>
      <JacoSelect
        label="Месяц"
        value={month}
        onChange={(event) => setMonth(event.target.value)}
        options={[
          { id: "2026-08", name: "Август 2026" },
          { id: "2026-09", name: "Сентябрь 2026" },
          { id: "2026-10", name: "Октябрь 2026" },
        ]}
        allowNone={false}
        defaultOpen
      />
    </StorySurface>
  );
}

export function SelectAppearanceAutocomplete() {
  const [cafe, setCafe] = useState(cafes[0]);

  return (
    <StorySurface>
      <JacoSelect
        label="Кафе — выбор"
        value={String(cafe.id)}
        onChange={(event) =>
          setCafe(cafes.find((option) => String(option.id) === event.target.value))
        }
        options={cafes}
        allowNone={false}
      />
      <JacoAutocomplete
        label="Кафе — поиск и выбор"
        options={cafes}
        value={cafe}
        onChange={(_event, option) => setCafe(option)}
        disableClearable
        selectAppearance
      />
    </StorySurface>
  );
}

export function SelectAppearanceAutocompletePopup() {
  const [cafe, setCafe] = useState(cafes[0]);

  return (
    <StorySurface>
      <JacoSelect
        label="Кафе — выбор"
        value={String(cafe.id)}
        onChange={(event) =>
          setCafe(cafes.find((option) => String(option.id) === event.target.value))
        }
        options={cafes}
        allowNone={false}
      />
      <JacoAutocomplete
        label="Кафе — поиск и выбор"
        options={cafes}
        value={cafe}
        onChange={(_event, option) => setCafe(option)}
        disableClearable
        selectAppearance
        open
        onClose={() => {}}
      />
    </StorySurface>
  );
}

export function EmptySelectPlaceholder() {
  const [hours, setHours] = useState("");

  return (
    <StorySurface>
      <JacoSelect
        label="Часы"
        value={hours}
        onChange={(event) => setHours(event.target.value)}
        options={[
          { id: "1", name: "10:00 - 22:00" },
          { id: "2", name: "10:00 - 16:00" },
        ]}
        allowNone={false}
      />
    </StorySurface>
  );
}

export function SelectNoneLabel() {
  const [cafe, setCafe] = useState("");

  return (
    <StorySurface>
      <JacoSelect
        label="Кафе"
        value={cafe}
        onChange={(event) => setCafe(event.target.value === "none" ? "" : event.target.value)}
        options={cafes}
        allowNone
        noneLabel="Все точки в городе"
      />
    </StorySurface>
  );
}

export function MultipleSelectWithSelectAll() {
  const [statuses, setStatuses] = useState([]);
  const [allStatuses, setAllStatuses] = useState(["1", "2", "3"]);
  const statusOptions = [
    { id: "1", name: "Зарегистрирована" },
    { id: "2", name: "Отправлена в кафе" },
    { id: "3", name: "Решена" },
  ];

  return (
    <StorySurface>
      <JacoSelect
        label="Статус"
        multiple
        allowNone={false}
        noneLabel="Все статусы"
        selectAllLabel="Все"
        withCheckboxes
        options={statusOptions}
        value={statuses}
        onChange={(event) => setStatuses(event.target.value)}
      />
      <JacoSelect
        label="Статус — выбраны все"
        multiple
        allowNone={false}
        noneLabel="Все статусы"
        selectAllLabel="Все"
        withCheckboxes
        options={statusOptions}
        value={allStatuses}
        onChange={(event) => setAllStatuses(event.target.value)}
      />
      <JacoSelect
        label="Без чекбоксов и пункта «Все» (по умолчанию)"
        multiple
        allowNone={false}
        options={statusOptions}
        value={["1", "2", "3"]}
      />
    </StorySurface>
  );
}

export function UnifiedDatePickerPopup() {
  const [date, setDate] = useState(dayjs("2026-09-16"));

  return (
    <StorySurface>
      <JacoDatePicker
        label="Дата"
        format="DD.MM.YYYY"
        value={date}
        onChange={setDate}
        open
        onClose={() => {}}
      />
    </StorySurface>
  );
}

export function PopupTimePicker() {
  const [time, setTime] = useState("09:00");

  return (
    <StorySurface>
      <JacoTimePicker
        picker
        label="Время начала работы"
        value={time}
        onChange={setTime}
      />
      <JacoTimePicker
        picker
        label="Недоступное время"
        value="18:00"
        disabled
      />
    </StorySurface>
  );
}

export function WorkTimeRange() {
  const [start, setStart] = useState("10:00");
  const [end, setEnd] = useState("22:00");

  return (
    <StorySurface>
      <Typography sx={{ fontWeight: 700 }}>Рабочее время сотрудника</Typography>
      <JacoTimeRangePicker
        startValue={start}
        endValue={end}
        onStartChange={setStart}
        onEndChange={setEnd}
      />
    </StorySurface>
  );
}

export function CityCafeSelection() {
  const [selectedCafes, setSelectedCafes] = useState([cafes[0]]);

  return (
    <StorySurface>
      <JacoCityCafe
        points={cafes.map((cafe) => ({
          ...cafe,
          city_id: cafe.name.startsWith("Самара") ? 2 : 1,
          organization: "Jaco",
        }))}
        value={selectedCafes}
        onChange={setSelectedCafes}
        label="Кафе"
        placeholder="Выберите кафе"
        withOrganizationMode={false}
        compact
      />
    </StorySurface>
  );
}

export function SelectWithUnavailableOptions() {
  const [category, setCategory] = useState("appointment");
  const [selected, setSelected] = useState([]);
  const categories = [
    { id: "territory", name: "Территория", unavailable: true },
    { id: "appointment", name: "По должности" },
  ];

  return (
    <StorySurface>
      <JacoSelect
        label="Категория шаблона"
        value={category}
        onChange={(event) => setCategory(event.target.value)}
        options={categories}
        getOptionDisabled={(option) => option.unavailable === true}
        allowNone={false}
      />
      <Typography
        variant="body2"
        color="text.secondary"
      >
        Территория недоступна: для всех доступных городов уже созданы шаблоны.
      </Typography>
      <JacoSelect
        label="Доступные категории"
        multiple
        withCheckboxes
        selectAllLabel="Все доступные"
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
        options={categories}
        getOptionDisabled={(option) => option.unavailable === true}
        allowNone={false}
      />
    </StorySurface>
  );
}

export function SearchableLongAppointmentList() {
  const appointments = [
    { id: 1, name: "Региональный управляющий" },
    { id: 2, name: "Ревизор" },
    { id: 3, name: "Ревизор" },
    ...Array.from({ length: 30 }, (_item, index) => ({
      id: index + 4,
      name: `Должность ${index + 1}`,
    })),
  ];
  const [appointment, setAppointment] = useState(appointments[0]);

  return (
    <StorySurface>
      <JacoSelect
        label="Категория шаблона"
        value="appointment"
        options={[
          { id: "territory", name: "Территория", disabled: true },
          { id: "appointment", name: "По должности" },
        ]}
        getOptionDisabled={(option) => option.disabled === true}
        allowNone={false}
      />
      <JacoAutocomplete
        label="Должность"
        placeholder="Поиск должности"
        options={appointments}
        value={appointment}
        onChange={(_event, option) => option && setAppointment(option)}
        isOptionEqualToValue={(option, value) => Number(option.id) === Number(value.id)}
        noOptionsText="Должность не найдена"
        openText="Показать должности"
        closeText="Закрыть список"
        disableClearable
        selectAppearance
        autocompleteSx={{
          "& .MuiOutlinedInput-root .MuiAutocomplete-endAdornment": { right: 12 },
        }}
        slotProps={{
          popupIndicator: { sx: { marginRight: 0 } },
          popper: { allowAdaptivePlacement: true },
          listbox: { sx: { maxHeight: "min(320px, calc(100dvh - 160px))", overflowY: "auto" } },
        }}
      />
    </StorySurface>
  );
}
