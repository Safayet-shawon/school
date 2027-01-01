'use client';

import { useEffect, useRef } from 'react';

/**
 * For a row of links or tabs that can be wider than the screen. It brings the open one into view
 * and marks the sides where the row goes on, which `.scroll-row` in base.css shows as a fade.
 */
export function useScrollRow<T extends HTMLElement>(open?: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const current = row.querySelector<HTMLElement>('[aria-current=page], [aria-selected=true]');
    // Moves only the row itself. scrollIntoView would also move the page.
    if (current) {
      row.scrollLeft = current.offsetLeft - (row.clientWidth - current.clientWidth) / 2;
    }
    const mark = () => {
      const before = row.scrollLeft > 1;
      const after = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
      row.dataset.more = before && after ? 'both' : before ? 'before' : after ? 'after' : 'none';
    };
    mark();
    row.addEventListener('scroll', mark, { passive: true });
    const size = new ResizeObserver(mark);
    size.observe(row);
    return () => {
      row.removeEventListener('scroll', mark);
      size.disconnect();
    };
  }, [open]);
  return ref;
}
