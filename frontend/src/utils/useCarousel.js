import { useCallback, useEffect, useRef, useState } from 'react';
export default function useCarousel(count, elementRef, interval = 1500) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [pageVisible, setPageVisible] = useState(!document.hidden);
  const [supportOpen, setSupportOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [revision, setRevision] = useState(0);
  const gesture = useRef(null);
  const suspended = paused || !onScreen || !pageVisible || supportOpen || dragging;
  useEffect(() => {
    const visibility = () => setPageVisible(!document.hidden);
    const support = event => setSupportOpen(Boolean(event.detail));
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('ev:support-panel', support);
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => setOnScreen(entries[0]?.isIntersecting ?? true)) : null;
    if (elementRef.current) observer?.observe(elementRef.current);
    return () => { observer?.disconnect(); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('ev:support-panel', support); };
  }, [elementRef]);
  useEffect(() => {
    if (suspended || count < 2) return;
    const timer = window.setTimeout(() => setActive(current => (current + 1) % count), interval);
    return () => window.clearTimeout(timer);
  }, [active, suspended, count, interval, revision]);
  const select = useCallback(index => { setActive((index % count + count) % count); setRevision(value => value + 1); }, [count]);
  const pointerDown = event => {
    if (event.pointerType === 'mouse' || event.isPrimary === false || event.target.closest('button,a,input,textarea,select')) return;
    gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const pointerUp = event => {
    const start = gesture.current; gesture.current = null; setDragging(false);
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) select(active + (dx < 0 ? 1 : -1));
  };
  return { active, paused, suspended, select, togglePause: () => setPaused(value => !value), gestureHandlers: { onPointerDown: pointerDown, onPointerUp: pointerUp, onPointerCancel: () => { gesture.current = null; setDragging(false); } } };
}
