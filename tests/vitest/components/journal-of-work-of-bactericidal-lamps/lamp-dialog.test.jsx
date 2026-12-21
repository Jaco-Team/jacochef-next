import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { act, fireEvent, renderWithProviders, screen } from "../../render";
import LampsModalAdd from "@/components/journal_of_work_of_bactericidal_lamps/Lamps_Modal_Add";

function lamp(overrides = {}) {
  return {
    id: 6,
    number: 3,
    name: "УФ Дезар 3",
    resource: 10800,
    place: "Зона пиццы",
    ...overrides,
  };
}

function openLamp(item = null) {
  const props = {
    open: true,
    onClose: vi.fn(),
    add: vi.fn(),
    lampEdit: item,
    fullScreen: false,
    showAlert: vi.fn(),
  };
  return { ...renderWithProviders(<LampsModalAdd {...props} />), props };
}

function pendingSave() {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

test("LAM-L01 a new lamp submits the entered model, placement, resource and number", async () => {
  const { props } = openLamp();
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: "Порядковый номер" }), "3");
  await user.type(screen.getByRole("textbox", { name: "Модель" }), "УФ Дезар 3");
  await user.type(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), "10800");
  await user.type(screen.getByRole("textbox", { name: "Где размещена" }), "Зона пиццы");
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: "",
    number: "3",
    name: "УФ Дезар 3",
    resource: "10800",
    place: "Зона пиццы",
  });
  expect(props.onClose).not.toHaveBeenCalled();
});

test("LAM-L02 editing submits the opened lamp identity and changed placement", async () => {
  const { props } = openLamp(lamp());
  const user = userEvent.setup();
  expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("УФ Дезар 3");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(10800);
  await user.clear(screen.getByRole("textbox", { name: "Где размещена" }));
  await user.type(screen.getByRole("textbox", { name: "Где размещена" }), "Моечная");
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 6,
    number: 3,
    name: "УФ Дезар 3",
    resource: 10800,
    place: "Моечная",
  });
});

test.each(["", 0, "0", null, undefined, "6a", true, [6], 2147483648].map((id) => [id]))(
  "LAM-L11 an edit with invalid ID %s cannot submit a new lamp",
  (id) => {
    const { props } = openLamp(lamp({ id }));
    expect(screen.getByRole("dialog", { name: "Редактирование лампы" })).toBeVisible();
    const save = screen.getByRole("button", { name: "Сохранить" });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(props.add).not.toHaveBeenCalled();
  },
);

test("LAM-L03 cancelling an edited lamp clears its draft before opening creation", async () => {
  const { props, rerender } = openLamp(lamp());
  const user = userEvent.setup();
  await user.keyboard("{Escape}");
  expect(props.onClose).toHaveBeenCalledOnce();
  expect(props.add).not.toHaveBeenCalled();
  rerender(
    <LampsModalAdd
      {...props}
      open={false}
      lampEdit={null}
    />,
  );
  rerender(
    <LampsModalAdd
      {...props}
      open
      lampEdit={null}
    />,
  );
  expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue("");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(null);
});

test("LAM-L04 opening creation after a successful edit does not reuse the previous lamp identity", async () => {
  const { props, rerender } = openLamp(lamp());
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.add).toHaveBeenCalledOnce();
  rerender(
    <LampsModalAdd
      {...props}
      open={false}
      lampEdit={null}
    />,
  );
  rerender(
    <LampsModalAdd
      {...props}
      open
      lampEdit={null}
    />,
  );
  expect(
    screen.getByRole("textbox", { name: "Модель" }),
    "Создание новой лампы не должно наследовать предыдущую модель",
  ).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(null);
  expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue("");
  await user.type(screen.getByRole("textbox", { name: "Порядковый номер" }), "4");
  await user.type(screen.getByRole("textbox", { name: "Модель" }), "Лампа моечной");
  await user.type(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), "9000");
  await user.type(screen.getByRole("textbox", { name: "Где размещена" }), "Моечная");
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.add.mock.calls).toEqual([
    [{ id: 6, number: 3, name: "УФ Дезар 3", resource: 10800, place: "Зона пиццы" }],
    [{ id: "", number: "4", name: "Лампа моечной", resource: "9000", place: "Моечная" }],
  ]);
});

test("LAM-L05 switching between existing lamps refreshes all form fields and the saved identity", async () => {
  const { props, rerender } = openLamp(lamp());
  const next = lamp({ id: 5, number: 2, name: "РБ-18-Я-ФП", resource: 9000, place: "Зона кассы" });
  rerender(
    <LampsModalAdd
      {...props}
      lampEdit={next}
    />,
  );
  expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("2");
  expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("РБ-18-Я-ФП");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(9000);
  expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue("Зона кассы");
  await userEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 5,
    number: 2,
    name: "РБ-18-Я-ФП",
    resource: 9000,
    place: "Зона кассы",
  });
});

test("LAM-L06 a closed lamp form only displays its current item after opening", () => {
  const props = { open: false, onClose: vi.fn(), add: vi.fn(), lampEdit: null, fullScreen: false };
  const { rerender } = renderWithProviders(<LampsModalAdd {...props} />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(props.add).not.toHaveBeenCalled();
  rerender(
    <LampsModalAdd
      {...props}
      open
      lampEdit={lamp()}
    />,
  );
  expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("УФ Дезар 3");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(10800);
});

test("LAM-L07 editing preserves zero numeric values and the existing lamp ID", async () => {
  const { props } = openLamp(lamp({ number: 0, resource: 0 }));
  expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("0");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(0);
  await userEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 6,
    number: 0,
    name: "УФ Дезар 3",
    resource: 0,
    place: "Зона пиццы",
  });
});

test.each(["new", "edit"])(
  "LAM-L08 pending %s save blocks repeated submissions until the callback settles",
  async (mode) => {
    const { props } = openLamp(mode === "edit" ? lamp() : null);
    const pending = pendingSave();
    props.add.mockReturnValueOnce(pending.promise);
    if (mode === "new") {
      fireEvent.change(screen.getByRole("textbox", { name: "Порядковый номер" }), {
        target: { value: "4" },
      });
      fireEvent.change(screen.getByRole("textbox", { name: "Модель" }), {
        target: { value: "Лампа моечной" },
      });
      fireEvent.change(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), {
        target: { value: "9000" },
      });
      fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
        target: { value: "Моечная" },
      });
    }
    const payload =
      mode === "edit"
        ? { id: 6, number: 3, name: "УФ Дезар 3", resource: 10800, place: "Зона пиццы" }
        : { id: "", number: "4", name: "Лампа моечной", resource: "9000", place: "Моечная" };
    const save = screen.getByRole("button", { name: "Сохранить", exact: true });
    act(() => {
      save.click();
      save.click();
    });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(props.add).toHaveBeenCalledExactlyOnceWith(payload);
    await act(async () => {
      pending.resolve();
      await pending.promise;
    });
    expect(save).toBeEnabled();
    expect(props.showAlert).not.toHaveBeenCalled();
    fireEvent.click(save);
    await act(async () => {});
    expect(props.add.mock.calls).toEqual([[payload], [payload]]);
  },
);

test("LAM-L09 a rejected save shows the existing failure message and allows retry without losing fields or ID", async () => {
  const { props } = openLamp(lamp());
  const pending = pendingSave();
  props.add.mockReturnValueOnce(pending.promise);
  const save = screen.getByRole("button", { name: "Сохранить", exact: true });
  fireEvent.click(save);
  expect(save).toBeDisabled();
  await act(async () => {
    pending.reject(new Error("Unexpected callback failure"));
  });
  expect(props.showAlert).toHaveBeenCalledExactlyOnceWith("Не удалось сохранить лампу");
  expect(save).toBeEnabled();
  expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("УФ Дезар 3");
  expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue("Зона пиццы");
  fireEvent.click(save);
  await act(async () => {});
  const payload = { id: 6, number: 3, name: "УФ Дезар 3", resource: 10800, place: "Зона пиццы" };
  expect(props.add.mock.calls).toEqual([[payload], [payload]]);
});

test("LAM-L10 closing and reopening creation retains the pending lock, then saves the current draft with an empty ID", async () => {
  const { props, rerender } = openLamp(lamp());
  const pending = pendingSave();
  props.add.mockReturnValueOnce(pending.promise);
  fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  await userEvent.keyboard("{Escape}");
  expect(props.onClose).toHaveBeenCalledOnce();
  rerender(
    <LampsModalAdd
      {...props}
      open={false}
      lampEdit={null}
    />,
  );
  rerender(
    <LampsModalAdd
      {...props}
      open
      lampEdit={null}
    />,
  );
  expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("");
  fireEvent.change(screen.getByRole("textbox", { name: "Порядковый номер" }), {
    target: { value: "4" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Модель" }), {
    target: { value: "Новая лампа" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), {
    target: { value: "9000" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
    target: { value: "Моечная" },
  });
  const save = screen.getByRole("button", { name: "Сохранить", exact: true });
  expect(save).toBeDisabled();
  fireEvent.click(save);
  expect(props.add).toHaveBeenCalledOnce();
  await act(async () => {
    pending.reject(new Error("Interrupted save"));
  });
  expect(save).toBeEnabled();
  expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("Новая лампа");
  fireEvent.click(save);
  await act(async () => {});
  expect(props.add).toHaveBeenLastCalledWith({
    id: "",
    number: "4",
    name: "Новая лампа",
    resource: "9000",
    place: "Моечная",
  });
  expect(props.add).toHaveBeenCalledTimes(2);
});
