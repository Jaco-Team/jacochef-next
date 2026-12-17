import { useState } from "react";
import { fireEvent, renderWithProviders, screen, within } from "../../render";
import { expect, test, vi } from "vitest";
import PageFilters from "@/components/bi/cafe_performance/components/PageFilters";
import ContestTab from "@/components/bi/cafe_performance/tabs/ContestTab";
import theme from "@/src/theme";
import { config, points, sharedFilters, uiContest } from "./fixtures";

function contest(extra = {}) {
  return {
    ...uiContest(),
    loadParticipants: vi.fn(),
    closeParticipants: vi.fn(),
    changeEmployee: vi.fn(),
    changeNomination: vi.fn(),
    ...extra,
  };
}

test("CON-F02 single employee uses one natural label without an all-employees placeholder", () => {
  renderWithProviders(<ContestTab contest={contest()} />);
  const input = screen.getByRole("combobox", { name: "Сотрудник" });
  expect(input).not.toHaveAttribute("placeholder");
  expect(input).toHaveValue("");
  const label = screen.getByText("Сотрудник", { selector: "label" });
  expect(label).toHaveAttribute("data-shrink", "false");
  fireEvent.focus(input);
  fireEvent.mouseDown(input);
  expect(input).not.toHaveAttribute("placeholder");
  expect(input).toHaveValue("");
  expect(label).toHaveAttribute("data-shrink", "true");
});

test("CON-F03 all nomination controls retain consistent typography when the selection changes", () => {
  const { rerender } = renderWithProviders(<ContestTab contest={contest()} />);
  const navigation = within(screen.getByRole("navigation", { name: "Номинация" }));
  const fontSize = (element) => {
    let size = "";
    for (let node = element; node && (!size || size === "inherit"); node = node.parentElement)
      size = getComputedStyle(node).fontSize;
    return size.endsWith("rem") ? `${parseFloat(size) * theme.typography.htmlFontSize}px` : size;
  };
  const initial = fontSize(navigation.getByRole("button", { name: "Король кухни", pressed: true }));
  for (const { id, name } of config.nominations) {
    rerender(<ContestTab contest={contest({ draft: { nomination: id, employee_id: null } })} />);
    expect(navigation.getByRole("button", { name, pressed: true })).toBeVisible();
    for (const button of navigation.getAllByRole("button")) expect(fontSize(button)).toBe(initial);
  }
});

test("CON-F04 contest cafe keeps the common control shape and multiple popup remains open", () => {
  const onFilterChange = vi.fn();
  const props = {
    filters: { ...sharedFilters, point_list: [points[0]] },
    points,
    periodPresets: [],
    onApply: vi.fn(),
    onFilterChange,
  };
  const { rerender } = renderWithProviders(<PageFilters {...props} />);
  const oldInput = screen.getByRole("combobox", { name: "Кафе" });
  const oldRoot = oldInput.closest(".MuiOutlinedInput-root");
  const radius = getComputedStyle(oldRoot).borderRadius;
  const font = getComputedStyle(oldInput).fontSize;
  rerender(
    <PageFilters
      {...props}
      contestConfig={config}
    />,
  );
  const input = screen.getByRole("combobox", { name: "Кафе" });
  expect(getComputedStyle(input.closest(".MuiOutlinedInput-root")).borderRadius).toBe(radius);
  expect(getComputedStyle(input).fontSize).toBe(font);
  fireEvent.focus(input);
  fireEvent.mouseDown(input);
  expect(input.closest(".MuiAutocomplete-root").querySelectorAll(".MuiChip-root")).toHaveLength(1);
  expect(
    screen.queryByRole("option", { name: points[0].name, exact: true }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("option", { name: points[1].name, exact: true }));
  expect(screen.getByRole("listbox")).toBeVisible();
  expect(screen.getAllByRole("option")).toHaveLength(1);
  expect(onFilterChange).toHaveBeenCalledWith("point_list", points);
});

test.each([
  "Выберите кафе для конкурса.",
  "Укажите обе даты.",
  "Дата начала позже даты окончания.",
])(
  "CON-F05 invalid criteria %s cannot open the employee dropdown or print its validation",
  (issue) => {
    renderWithProviders(
      <ContestTab
        contest={contest({
          canLoadParticipants: false,
          validationError: issue,
          error: "",
          participants: {
            options: [],
            loading: false,
            loaded: false,
            error: "",
            validationError: issue,
          },
        })}
      />,
    );
    const field = screen.getByRole("combobox", { name: "Сотрудник" });
    expect(field).toBeDisabled();
    fireEvent.mouseDown(field);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.queryByText(issue, { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Повторить/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Сотрудники не найдены", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText("Не удалось загрузить список сотрудников.")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Выберите кафе и период и нажмите «Показать»."),
    ).not.toBeInTheDocument();
  },
);

test("CON-F06 employee control keeps its size and selection across focus/open", () => {
  const option = { id: 7, name: "Иванов Иван", label: "Иванов Иван" };
  const state = contest({
    participants: { options: [option], loading: false, loaded: true, error: "" },
  });
  const { rerender } = renderWithProviders(<ContestTab contest={state} />);
  const checkSize = () => {
    const employee = screen.getByRole("combobox", { name: "Сотрудник" });
    const root = employee.closest(".MuiOutlinedInput-root");
    expect(root).toHaveClass("MuiInputBase-sizeSmall");
    expect(getComputedStyle(root).minHeight).toBe("44px");
    expect(employee).not.toHaveAttribute("placeholder");
    expect(screen.getAllByText("Сотрудник", { selector: "label" })).toHaveLength(1);
    return employee;
  };
  const employee = checkSize();
  fireEvent.focus(employee);
  checkSize();
  fireEvent.mouseDown(employee);
  checkSize();
  fireEvent.click(screen.getByRole("option", { name: "Иванов Иван", exact: true }));
  expect(state.changeEmployee).toHaveBeenCalledWith(7);
  rerender(<ContestTab contest={{ ...state, draft: { ...state.draft, employee_id: 7 } }} />);
  expect(checkSize()).toHaveValue("Иванов Иван");
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Сотрудник" }));
  expect(checkSize()).toHaveValue("Иванов Иван");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Сотрудник" }), { key: "Escape" });
  expect(checkSize()).toHaveValue("Иванов Иван");
});

test("CON-F07 removing every cafe chip hides the static hint but keeps Apply blocked", () => {
  const onApply = vi.fn();
  function Filters() {
    const [filters, setFilters] = useState({ ...sharedFilters, point_list: points });
    return (
      <PageFilters
        filters={filters}
        points={points}
        contestConfig={config}
        periodPresets={[]}
        onFilterChange={(key, value) => setFilters((state) => ({ ...state, [key]: value }))}
        onApply={onApply}
      />
    );
  }
  renderWithProviders(<Filters />);
  const cafe = screen.getByRole("combobox", { name: "Кафе" });
  const root = cafe.closest(".MuiAutocomplete-root");
  expect(root.querySelectorAll(".MuiChip-root")).toHaveLength(points.length);
  for (const point of points) {
    const chip = within(root).getByText(point.name, { exact: true }).closest(".MuiChip-root");
    fireEvent.click(chip.querySelector(".MuiChip-deleteIcon"));
  }
  expect(root.querySelectorAll(".MuiChip-root")).toHaveLength(0);
  expect(screen.queryByText("Выберите кафе для конкурса.")).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(cafe).not.toHaveAttribute("aria-invalid", "true");
  const apply = screen.getByRole("button", { name: "Показать", exact: true });
  expect(apply).toBeDisabled();
  fireEvent.click(apply);
  expect(onApply).not.toHaveBeenCalled();
});

test("CON-F08 the future contest notice belongs to Date from and is neutral rather than an invalid date", () => {
  vi.setSystemTime(new Date("2026-08-31T12:00:00+04:00"));
  const onApply = vi.fn();
  renderWithProviders(
    <PageFilters
      filters={sharedFilters}
      points={points}
      contestConfig={config}
      periodPresets={[]}
      onFilterChange={vi.fn()}
      onApply={onApply}
    />,
  );
  const start = screen.getByRole("group", { name: "Дата от", exact: true });
  const end = screen.getByRole("group", { name: "Дата до", exact: true });
  const note = screen.getByText("Конкурс начинается 01.09.2026.", { exact: true });
  expect(note).toBeVisible();
  expect(start).not.toHaveAttribute("aria-invalid", "true");
  expect(end).not.toHaveAttribute("aria-invalid", "true");
  expect((start.getAttribute("aria-describedby") || "").split(/\s+/)).toContain(note.id);
  expect(note).not.toHaveAttribute("role", "alert");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  const apply = screen.getByRole("button", { name: "Показать", exact: true });
  expect(apply).toBeDisabled();
  fireEvent.click(apply);
  expect(onApply).not.toHaveBeenCalled();
});

test.each([{ selected: [] }, { selected: points }])(
  "CON-F09 shared date helper space and responsive alignment survive tab and error changes with selected cafes %j",
  ({ selected }) => {
    vi.setSystemTime(new Date("2026-12-07T10:00:00+04:00"));
    const props = {
      filters: { ...sharedFilters, point_list: selected },
      points,
      periodPresets: [],
      onFilterChange: vi.fn(),
      onApply: vi.fn(),
      reserveDateHelper: true,
    };
    const { rerender } = renderWithProviders(<PageFilters {...props} />);
    const layout = () => {
      const start = screen.getByRole("group", { name: "Дата от", exact: true });
      const end = screen.getByRole("group", { name: "Дата до", exact: true });
      const helperStyles = [start, end].map((field) => {
        const helper = field
          .closest(".MuiFormControl-root")
          .querySelector(".MuiFormHelperText-root");
        expect(helper).toBeInTheDocument();
        const style = getComputedStyle(helper);
        expect(style.minHeight).toBe("32px");
        expect(style.marginTop).toBe("4px");
        return [style.minHeight, style.lineHeight, style.marginTop, style.marginBottom];
      });
      const stacks = [];
      for (let node = start.parentElement; node; node = node.parentElement) {
        if (node.classList.contains("MuiStack-root")) stacks.push(node.className);
      }
      return { helperStyles, stacks };
    };
    const initial = layout();
    rerender(
      <PageFilters
        {...props}
        contestConfig={config}
      />,
    );
    expect(layout()).toEqual(initial);
    rerender(
      <PageFilters
        {...props}
        contestConfig={config}
        filters={{ ...props.filters, date_start: "2026-12-08", date_end: "2026-09-01" }}
      />,
    );
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(layout()).toEqual(initial);
    expect(screen.getByRole("button", { name: "Показать", exact: true })).toBeDisabled();
    rerender(<PageFilters {...props} />);
    expect(layout()).toEqual(initial);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  },
);

test("CON-F10 a page without the contest keeps ordinary dates without extra helper rows", () => {
  renderWithProviders(
    <PageFilters
      filters={sharedFilters}
      points={points}
      periodPresets={[]}
      onFilterChange={vi.fn()}
      onApply={vi.fn()}
      reserveDateHelper={false}
    />,
  );
  for (const label of ["Дата от", "Дата до"]) {
    const field = screen.getByRole("group", { name: label, exact: true });
    expect(
      field.closest(".MuiFormControl-root").querySelector(".MuiFormHelperText-root"),
    ).toBeNull();
  }
});
