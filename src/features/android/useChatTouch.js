import { useEffect, useRef } from "react";

// Some WebViews don't fire contextmenu on buttons. Detect a hold ourselves
// and cancel it as soon as the gesture becomes a scroll or swipe.
export function useChatTouch() {
  const gesture = useRef(null);
  const held = useRef(null);
  function clear() {
    const g = gesture.current;
    if (!g) return;
    clearTimeout(g.timer);
    g.element.style.removeProperty("--swipe");
    g.element.removeAttribute("data-swiping");
    gesture.current = null;
  }
  useEffect(() => clear, []);
  return (item, hold, reply) => ({
    onPointerDown(event) {
      clear();
      held.current = null;
      const element = event.currentTarget;
      const control = event.target.closest("button,a,input,dialog");
      if (
        !event.isPrimary ||
        event.pointerType !== "touch" ||
        (control && control !== element)
      )
        return;
      const timer = setTimeout(() => {
        clear();
        if (element.isConnected) {
          held.current = element;
          preventReleaseTap();
          hold(item);
        }
      }, 460);
      gesture.current = {
        id: event.pointerId,
        element,
        timer,
        x: event.clientX,
        y: event.clientY,
        distance: 0,
      };
    },
    onContextMenu(event) {
      if (event.target.closest("dialog")) return;
      event.preventDefault();
      clear();
      if (held.current !== event.currentTarget) hold(item);
      held.current = event.currentTarget;
    },
    onPointerMove(event) {
      const g = gesture.current;
      if (!g || g.id !== event.pointerId) return;
      const dx = event.clientX - g.x,
        dy = Math.abs(event.clientY - g.y);
      if (Math.abs(dx) < 8 && dy < 8 && !g.distance) return;
      clearTimeout(g.timer);
      if (!reply || dx < -8 || (dy > 9 && dy > dx)) return clear();
      if (dx < 8 && !g.distance) return;
      g.distance = Math.min(80, Math.max(0, dx));
      g.element.dataset.swiping = g.distance >= 56 ? "ready" : "drag";
      g.element.style.setProperty("--swipe", g.distance + "px");
    },
    onPointerUp(event) {
      const g = gesture.current;
      clear();
      if (
        g?.id === event.pointerId &&
        g.distance >= 56 &&
        g.element === event.currentTarget
      )
        reply?.(item);
    },
    onPointerCancel: clear,
    onLostPointerCapture: clear,
  });
}

// Lifting a finger after opening a sheet can click the backdrop or an action.
function preventReleaseTap() {
  const controller = new AbortController();
  const { signal } = controller;
  const release = () => controller.abort();
  document.addEventListener(
    "touchend",
    (event) => {
      if (event.cancelable) event.preventDefault();
      release();
    },
    { signal, capture: true, passive: false },
  );
  document.addEventListener("touchcancel", release, { signal, capture: true });
  document.addEventListener("pointerdown", release, { signal, capture: true });
}
