import { useState } from "react";
import { expect, test, vi } from "vitest";
import { renderWithProviders, screen, fireEvent } from "../../render";
import JacoSelect from "@/design-system/shared/ui/JacoSelect";

const options = [
  { id: "1", name: "Недоступная", disabled: true },
  { id: "2", name: "Доступная" },
  { id: "3", name: "Другая" },
];
const getOptionDisabled = (option) => option.disabled === true;

test("opt-in disabled option rejects clicks and keyboard while enabled options remain usable", () => {
  const onChange = vi.fn();
  renderWithProviders(
    <JacoSelect
      label="Категория"
      options={options}
      value="2"
      allowNone={false}
      getOptionDisabled={getOptionDisabled}
      onChange={onChange}
    />,
  );
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категория" }));
  const disabled = screen.getByRole("option", { name: "Недоступная" });
  expect(disabled).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(disabled);
  fireEvent.keyDown(disabled, { key: "Enter", code: "Enter" });
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Home" });
  expect(screen.getByRole("option", { name: "Доступная" })).toHaveFocus();
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowDown" });
  expect(screen.getByRole("option", { name: "Другая" })).toHaveFocus();
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Home" });
  expect(screen.getByRole("option", { name: "Доступная" })).toHaveFocus();
  fireEvent.click(screen.getByRole("option", { name: "Другая" }));
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange.mock.calls[0][0].target.value).toBe("3");
});

test("without opt-in callback pre-existing option metadata does not change availability", () => {
  const onChange = vi.fn();
  renderWithProviders(
    <JacoSelect
      label="Категория"
      options={options}
      value="2"
      allowNone={false}
      onChange={onChange}
    />,
  );
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категория" }));
  const option = screen.getByRole("option", { name: "Недоступная" });
  expect(option).not.toHaveAttribute("aria-disabled", "true");
  fireEvent.click(option);
  expect(onChange.mock.calls[0][0].target.value).toBe("1");
});

function MultipleSelect({ initial = [] }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <JacoSelect
        label="Категории"
        options={options}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        multiple
        selectAllLabel="Все"
        allowNone={false}
        getOptionDisabled={getOptionDisabled}
      />
      <output aria-label="Выбранные значения">{value.join(",")}</output>
    </>
  );
}

test("select all only adds enabled options and preserves a previously selected disabled value", () => {
  renderWithProviders(<MultipleSelect initial={["1"]} />);
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категории" }));
  fireEvent.click(screen.getByRole("option", { name: "Все", exact: true }));
  expect(screen.getByLabelText("Выбранные значения")).toHaveTextContent("1,2,3");
  fireEvent.click(screen.getByRole("option", { name: "Все", exact: true }));
  expect(screen.getByLabelText("Выбранные значения")).toHaveTextContent(/^1$/);
  fireEvent.click(screen.getByRole("option", { name: "Другая" }));
  expect(screen.getByLabelText("Выбранные значения")).toHaveTextContent("3,1");
});

test("select all cannot add disabled options when no options are enabled", () => {
  const onChange = vi.fn();
  renderWithProviders(
    <JacoSelect
      label="Категории"
      options={[options[0]]}
      value={[]}
      multiple
      selectAllLabel="Все"
      allowNone={false}
      getOptionDisabled={getOptionDisabled}
      onChange={onChange}
    />,
  );
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категории" }));
  const all = screen.getByRole("option", { name: "Все", exact: true });
  expect(all).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(all);
  expect(onChange).not.toHaveBeenCalled();
});
