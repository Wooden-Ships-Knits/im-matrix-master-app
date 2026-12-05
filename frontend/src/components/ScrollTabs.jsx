import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * A row of tabs that scrolls sideways when there are more than fit — the
 * release plan's releases, two dozen in a season. ‹ › at the ends page
 * through it (and, with a style dragged over them, roll it along so a far
 * release can be reached); the mouse wheel scrolls it, not only a
 * trackpad; an end fades where there is more; and the open tab is brought
 * into view whenever it changes. The tabs are the children.
 */
export default function ScrollTabs({ className = '', label, activeKey, onKeyDown, children }) {
  const ref = useRef(null);
  const [more, setMore] = useState({ left: false, right: false });
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  };
  useLayoutEffect(() => {
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  useEffect(measure);
  // The open tab in view, centred if it was out of it.
  useEffect(() => {
    const el = ref.current;
    const on = el?.querySelector('[aria-selected="true"]');
    if (!on) return;
    const from = on.offsetLeft;
    const to = from + on.offsetWidth;
    if (from < el.scrollLeft || to > el.scrollLeft + el.clientWidth) {
      el.scrollTo({ left: from - (el.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
    }
  }, [activeKey]);
  // An up-and-down wheel scrolls the row sideways — until its end, where the
  // page takes over again. Not passive, or it could not stop the page.
  useEffect(() => {
    const el = ref.current;
    const wheel = (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const next = Math.min(Math.max(el.scrollLeft + e.deltaY, 0), el.scrollWidth - el.clientWidth);
      if (Math.abs(next - el.scrollLeft) < 1) return;
      e.preventDefault();
      el.scrollLeft = next;
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const page = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  const roll = (dir) => { if (ref.current) ref.current.scrollLeft += dir * 14; };
  const step = (dir) => (
    <button type="button" className={`rp-tabs-step is-${dir < 0 ? 'left' : 'right'}`} tabIndex={-1}
      aria-label={dir < 0 ? 'Scroll the tabs back' : 'Scroll the tabs on'}
      disabled={dir < 0 ? !more.left : !more.right}
      onClick={() => page(dir)} onDragOver={() => roll(dir)}>
      {dir < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
    </button>
  );
  return (
    <div className={`rp-tabs-wrap${more.left ? ' more-left' : ''}${more.right ? ' more-right' : ''}`}>
      {step(-1)}
      <nav ref={ref} className={`rp-tabs ${className}`.trim()} role="tablist" aria-label={label}
        onKeyDown={onKeyDown} onScroll={measure}>
        {children}
      </nav>
      {step(1)}
    </div>
  );
}
