import { useCallback, useEffect, useRef, useState } from "react";

// Pointer capture keeps a touch drag alive outside its starting card. Targets are
// hit-tested in screen coordinates, including while the viewport is moving.
export default function useHierarchyFlowDrag(canvas, flow, disabled, onDrop) {
  const gesture = useRef(null);
  const frame = useRef(null);
  const previewRef = useRef(null);
  const [active, setActive] = useState(null);
  const [over, setOver] = useState(null);

  const clear = useCallback(() => {
    const pointer = gesture.current;
    gesture.current = null;
    cancelAnimationFrame(frame.current);
    if (pointer && canvas.current?.hasPointerCapture(pointer.id)) {
      canvas.current.releasePointerCapture(pointer.id);
    }
    setActive(null);
    setOver(null);
  }, [canvas]);

  useEffect(() => {
    if (disabled) clear();
  }, [disabled, clear]);

  useEffect(() => {
    const escape = (event) => {
      if (event.key === "Escape" && gesture.current) clear();
    };
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", clear);
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", clear);
    };
  }, [clear]);

  const targetAt = (x, y) => {
    const element = document.elementFromPoint(x, y)?.closest("[data-hierarchy-drop]");
    return element && canvas.current?.contains(element) ? element.dataset.hierarchyDrop : null;
  };

  const updatePreview = () => {
    const pointer = gesture.current;
    if (!pointer?.dragging || !canvas.current) return;
    const bounds = canvas.current.getBoundingClientRect();
    const { x, y } = pointer;
    if (previewRef.current) {
      previewRef.current.style.transform = `translate(${x - bounds.left + 12}px, ${y - bounds.top + 12}px)`;
    }
    const nearEdge = (position, start, end) => {
      const margin = 44;
      if (position < start + margin) return Math.min(12, (start + margin - position) / 3);
      if (position > end - margin) return -Math.min(12, (position - end + margin) / 3);
      return 0;
    };
    if (flow && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
      const dx = nearEdge(x, bounds.left, bounds.right);
      const dy = nearEdge(y, bounds.top, bounds.bottom);
      if (dx || dy) {
        const view = flow.getViewport();
        flow.setViewport({ ...view, x: view.x + dx, y: view.y + dy });
      }
    }
    const nextTarget = targetAt(x, y);
    if (nextTarget !== pointer.over) {
      pointer.over = nextTarget;
      setOver(nextTarget);
    }
    frame.current = requestAnimationFrame(updatePreview);
  };

  const start = (event, source, name) => {
    if (disabled || !event.isPrimary || event.button !== 0 || gesture.current) return;
    event.stopPropagation();
    event.preventDefault();
    gesture.current = {
      id: event.pointerId,
      source,
      name,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      dragging: false,
      over: null,
    };
    canvas.current.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event) => {
    const pointer = gesture.current;
    if (pointer?.id !== event.pointerId) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (
      !pointer.dragging &&
      Math.hypot(pointer.x - pointer.startX, pointer.y - pointer.startY) >= 5
    ) {
      pointer.dragging = true;
      setActive({ source: pointer.source, name: pointer.name });
      frame.current = requestAnimationFrame(updatePreview);
    }
  };
  const onPointerUp = (event) => {
    const pointer = gesture.current;
    if (pointer?.id !== event.pointerId) return;
    const target = targetAt(event.clientX, event.clientY);
    clear();
    if (!disabled && pointer.dragging && target) onDrop(pointer.source, target);
  };
  const cancelPointer = (event) => {
    if (gesture.current?.id === event.pointerId) clear();
  };
  const onLostPointerCapture = (event) => {
    if (event.target === canvas.current) cancelPointer(event);
  };

  return {
    start,
    active,
    over,
    previewRef,
    pointerHandlers: {
      onPointerMove,
      onPointerUp,
      onPointerCancel: cancelPointer,
      onLostPointerCapture,
    },
  };
}
