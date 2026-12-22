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
        component: `Импортируйте поля из \`@/design-system/shared/ui\`. В управляемом поле значение хранит экран: передайте \`value\` и \`onChange\`.

- **\`JacoTextInput\`** — текст и числа в формах и фильтрах. Например, номер заказа в модуле «Заказы». Есть состояния ошибки и блокировки.
- **\`JacoSearchField\`** — поиск по списку с кнопкой очистки, например в модуле «Уборки и заготовки».
- **\`JacoSelect\`** — выбор из готового списка: одного значения или нескольких. Ниже показаны пустой выбор, недоступные пункты и выбор всех вариантов.
- **\`JacoAutocomplete\`** — поиск по длинному списку. \`freeSolo\` разрешает ввод значения, которого нет в вариантах.
- **\`JacoDatePicker\`** — дата в фильтре или форме. Например, период в модулях «Заказы» и «Сквозная аналитика». Показаны заполненное и пустое поле, блокировка и допустимый диапазон через \`minDate\` / \`maxDate\`.
- **\`JacoTimePicker\` / \`JacoTimeRangePicker\`** — одно время или начало и конец интервала, например в модуле «График работы (наиновейший)».
- **\`JacoCityCafe\`** — выбор кафе с поиском и группировкой по городам или организациям. Используется для фильтрации данных по выбранным кафе и для выбора кафе в настройках. Модули: «Статьи ДДС», «Отзывы кафе», «Уборки и заготовки», «Заказы», «Расход по накладным», «График работы (наиновейший)», «Статистика продаж». \`onChange\` возвращает массив объектов кафе.`,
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
  const [date, setDate] = useState(dayjs("2026-09-16"));
  const [emptyDate, setEmptyDate] = useState(null);
  const [limitedDate, setLimitedDate] = useState(dayjs("2026-09-16"));

  return (
    <StorySurface>
      <Typography sx={{ fontWeight: 700 }}>Состояния полей</Typography>
      <JacoTextInput
        label="Ошибка"
        value="25"
        error
        helperText="Значение должно быть от 0 до 24"
      />
      <JacoTextInput
        label="Недоступное поле"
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
        label="Недоступный выбор"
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
      <Typography sx={{ fontWeight: 700 }}>Выбор даты</Typography>
      <JacoDatePicker
        label="Выбранная дата"
        value={date}
        onChange={setDate}
      />
      <JacoDatePicker
        label="Дата не выбрана"
        value={emptyDate}
        onChange={setEmptyDate}
      />
      <JacoDatePicker
        label="Недоступная дата"
        value={dayjs("2026-09-16")}
        disabled
      />
      <JacoDatePicker
        label="Дата в пределах сентября"
        value={limitedDate}
        onChange={setLimitedDate}
        minDate={dayjs("2026-09-01")}
        maxDate={dayjs("2026-09-30")}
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

UnifiedDatePickerPopup.parameters = {
  docs: {
    description: {
      story:
        "Открытый календарь показывает дни, переход между месяцами и кнопки выбора. Значение хранится в value, изменение приходит в onChange.",
    },
  },
};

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

FormStates.parameters = {
  docs: {
    description: {
      story:
        "Сравните дату с выбранным значением, пустое и заблокированное поле. Последний календарь позволяет выбрать только даты сентября: границы заданы через minDate и maxDate.",
    },
  },
};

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

CityCafeSelection.parameters = {
  docs: {
    description: {
      story:
        "Выберите одно или несколько кафе. Список сгруппирован по городам; onChange передаёт выбранные объекты кафе. Такой фильтр есть в модулях «Отзывы кафе» и «Расход по накладным».",
    },
  },
};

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
