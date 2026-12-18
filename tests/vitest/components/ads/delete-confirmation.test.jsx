import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import AdsDeleteConfirmation from "@/components/ads/AdsDeleteConfirmation";

vi.mock("@/design-system/shared/ui", () => ({
  JacoModal: ({ open, title, onClose, children, actions }) =>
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
  JacoButton: ({ children, onClick, disabled }) => (
    <button
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  ),
}));

beforeEach(() => vi.useFakeTimers());

function setup() {
  const onClose = vi.fn();
  const onConfirm = vi.fn();
  const props = { open: true, onClose, onConfirm };
  return { ...render(<AdsDeleteConfirmation {...props} />), props, onClose, onConfirm };
}

function advance(milliseconds) {
  act(() => vi.advanceTimersByTime(milliseconds));
}

test("deletion starts only after OK and fires once after five seconds", () => {
  const { onConfirm, onClose } = setup();
  advance(10000);
  expect(onConfirm).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "ОК" })).toBeEnabled();

  fireEvent.click(screen.getByRole("button", { name: "ОК" }));
  expect(screen.getByRole("button", { name: "ОК" })).toBeDisabled();
  expect(screen.getByText("можно отменить 5 сек. …")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "ОК" }));
  advance(4999);
  expect(onConfirm).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  advance(1);
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
  advance(10000);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test.each(["Отмена", "Закрыть окно"])("%s cancels a running deletion", (buttonName) => {
  const { onConfirm, onClose } = setup();
  fireEvent.click(screen.getByRole("button", { name: "ОК" }));
  advance(2000);
  fireEvent.click(screen.getByRole("button", { name: buttonName }));
  advance(10000);
  expect(onConfirm).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("unmount cancels the pending callback", () => {
  const { onConfirm, onClose, unmount } = setup();
  fireEvent.click(screen.getByRole("button", { name: "ОК" }));
  advance(2000);
  unmount();
  advance(10000);
  expect(onConfirm).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

test("closing externally and reopening resets the countdown and callback target", () => {
  const { props, rerender, onConfirm } = setup();
  fireEvent.click(screen.getByRole("button", { name: "ОК" }));
  advance(2000);
  rerender(
    <AdsDeleteConfirmation
      {...props}
      open={false}
    />,
  );
  advance(10000);
  expect(onConfirm).not.toHaveBeenCalled();

  const nextConfirm = vi.fn();
  rerender(
    <AdsDeleteConfirmation
      {...props}
      onConfirm={nextConfirm}
    />,
  );
  expect(screen.queryByText(/можно отменить/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "ОК" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "ОК" }));
  advance(5000);
  expect(nextConfirm).toHaveBeenCalledTimes(1);
  expect(onConfirm).not.toHaveBeenCalled();
});
