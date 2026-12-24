import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useJacoConfirm } from "@/design-system/shared/ui/JacoConfirm";

vi.mock("@/design-system/shared/ui/JacoModal", () => ({
  default: ({ open, title, onClose, children, actions }) =>
    open ? (
      <section
        role="dialog"
        aria-label={title}
      >
        <button onClick={onClose}>Закрыть окно</button>
        {children}
        {actions}
      </section>
    ) : null,
}));
vi.mock("@/design-system/shared/ui/JacoButton", () => ({
  default: ({ children, onClick, disabled, ref }) => (
    <button
      ref={ref}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  ),
}));

function Harness({ callback, options, delay }) {
  const { withConfirm, ConfirmDialog } = useJacoConfirm();
  return (
    <>
      <button onClick={withConfirm(callback, options, delay)}>Начать</button>
      <ConfirmDialog />
    </>
  );
}

test("runs immediately after OK when delay is absent", async () => {
  const callback = vi.fn();
  render(
    <Harness
      callback={callback}
      options={{ message: "Удалить?" }}
    />,
  );
  fireEvent.click(screen.getByText("Начать"));
  expect(screen.getByText("Удалить?")).toBeInTheDocument();
  fireEvent.click(screen.getByText("ОК"));
  await act(async () => {});
  expect(callback).toHaveBeenCalledOnce();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("starts a cancellable countdown only after OK with positional delay", async () => {
  vi.useFakeTimers();
  const callback = vi.fn();
  render(
    <Harness
      callback={callback}
      options="Удалить запись?"
      delay={3}
    />,
  );
  fireEvent.click(screen.getByText("Начать"));
  act(() => vi.advanceTimersByTime(3000));
  expect(callback).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("ОК"));
  expect(screen.getByText("Можно отменить: 3 сек.")).toBeInTheDocument();
  expect(screen.getByText("ОК")).toBeDisabled();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("Можно отменить: 2 сек.")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Нет"));
  act(() => vi.advanceTimersByTime(5000));
  expect(callback).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("runs exactly once after object-option delay expires", async () => {
  vi.useFakeTimers();
  const callback = vi.fn();
  render(
    <Harness
      callback={callback}
      options={{ message: "Удалить?", delay: 2 }}
    />,
  );
  fireEvent.click(screen.getByText("Начать"));
  fireEvent.click(screen.getByText("ОК"));
  act(() => vi.advanceTimersByTime(1999));
  expect(callback).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTime(1));
  expect(callback).toHaveBeenCalledOnce();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("closing the dialog stops a running countdown", () => {
  vi.useFakeTimers();
  const callback = vi.fn();
  render(
    <Harness
      callback={callback}
      options={{ delay: 2 }}
    />,
  );
  fireEvent.click(screen.getByText("Начать"));
  fireEvent.click(screen.getByText("ОК"));
  fireEvent.click(screen.getByText("Закрыть окно"));
  act(() => vi.advanceTimersByTime(5000));
  expect(callback).not.toHaveBeenCalled();
});

test("unmount stops a running countdown", () => {
  vi.useFakeTimers();
  const callback = vi.fn();
  const { unmount } = render(
    <Harness
      callback={callback}
      options={{ delay: 2 }}
    />,
  );
  fireEvent.click(screen.getByText("Начать"));
  fireEvent.click(screen.getByText("ОК"));
  unmount();
  act(() => vi.advanceTimersByTime(5000));
  expect(callback).not.toHaveBeenCalled();
});
