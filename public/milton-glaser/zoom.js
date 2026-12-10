'use strict';
window.ZineZoom = function createZoom(reader, onChange, cancelHeldPage, bookSize) {
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const view = { scale: 1, x: 0, y: 0 };
  const touches = new Map();
  let pinch = null, nativeGesture = null, ownsTouches = false, cursor = null;
  const center = () => ({ x: reader.clientWidth / 2, y: reader.clientHeight / 2 });
  const point = event => ({ x: event.clientX, y: event.clientY });
  const snapshot = focus => ({ focus, ...view });

  function place(scale, x, y) {
    const book = bookSize();
    function limit(screen, paper) {
      // Keep some paper within reach even after a long trackpad scroll.
      const visible = Math.min(screen, paper * scale) / 4;
      return Math.min((scale - 1) * screen / 2, (screen + paper * scale) / 2 - visible);
    }
    const limitX = limit(reader.clientWidth, book.width);
    const limitY = limit(reader.clientHeight, book.height);
    view.scale = scale;
    view.x = clamp(x, -limitX, limitX);
    view.y = clamp(y, -limitY, limitY);
    onChange(view);
  }

  // Keep the same point on the paper under the moving midpoint of the fingers.
  function magnify(start, focus, factor) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const scale = clamp(start.scale * factor, 1, 5);
    const ratio = scale / start.scale, c = center();
    place(scale, focus.x - c.x - (start.focus.x - c.x - start.x) * ratio,
      focus.y - c.y - (start.focus.y - c.y - start.y) * ratio);
  }

  function fingers() {
    const [a, b] = touches.values();
    return { focus: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) };
  }

  function beginPinch() {
    const { focus, distance } = fingers();
    pinch = { ...snapshot(focus), distance };
    ownsTouches = true;
    nativeGesture = null;
    cancelHeldPage();
  }

  function consumeTouch(event) {
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  }

  reader.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') { cursor = point(event); return; }
    touches.set(event.pointerId, point(event));
    reader.setPointerCapture(event.pointerId);
    if (touches.size === 2) beginPinch();
    if (ownsTouches) consumeTouch(event);
  }, true);

  reader.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch') { cursor = point(event); return; }
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, point(event));
    if (!ownsTouches) return;
    if (pinch) {
      const current = fingers();
      magnify(pinch, current.focus, current.distance / pinch.distance);
    }
    consumeTouch(event);
  }, true);

  function releaseTouch(event) {
    if (!touches.delete(event.pointerId) || !ownsTouches) return;
    // A finger left on the glass still belongs to the pinch until it lifts.
    consumeTouch(event);
    if (touches.size >= 2) beginPinch();
    else pinch = null;
    if (!touches.size) ownsTouches = false;
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    reader.addEventListener(type, releaseTouch, true);
  }

  reader.addEventListener('wheel', event => {
    if (!event.ctrlKey && view.scale === 1) return;
    event.preventDefault();
    if (nativeGesture || ownsTouches) return;
    cancelHeldPage();
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? reader.clientHeight : 1;
    if (event.ctrlKey) {
      const focus = point(event);
      magnify(snapshot(focus), focus, Math.exp(clamp(-event.deltaY * units * .01, -2, 2)));
    } else {
      place(view.scale, view.x - event.deltaX * units, view.y - event.deltaY * units);
    }
  }, { passive: false });

  // Safari trackpads report a cumulative gesture scale. On touchscreens the
  // pointer stream above also supplies the two positions needed for panning.
  function nativeFocus(event) {
    return Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
      && (event.clientX !== 0 || event.clientY !== 0) ? point(event) : cursor || center();
  }
  reader.addEventListener('gesturestart', event => {
    event.preventDefault();
    if (touches.size) return;
    cancelHeldPage();
    nativeGesture = snapshot(nativeFocus(event));
  }, { passive: false });
  reader.addEventListener('gesturechange', event => {
    event.preventDefault();
    if (nativeGesture) magnify(nativeGesture, nativeFocus(event), event.scale);
  }, { passive: false });
  reader.addEventListener('gestureend', event => {
    event.preventDefault();
    nativeGesture = null;
  }, { passive: false });

  window.addEventListener('blur', () => {
    touches.clear(); pinch = null; nativeGesture = null; ownsTouches = false;
  });

  return {
    view,
    get gesturing() { return ownsTouches || !!nativeGesture; },
    resize() {
      place(view.scale, view.x, view.y);
      if (pinch) beginPinch();
    },
    key(key) {
      if (!['+', '=', '-', '0'].includes(key)) return false;
      if (!ownsTouches) {
        cancelHeldPage();
        const focus = center();
        magnify(snapshot(focus), focus, key === '0' ? 1 / view.scale : key === '-' ? .8 : 1.25);
      }
      return true;
    }
  };
};
