'use client';

import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import type { Key, ReactNode } from 'react';

interface ExitListProps<T> {
  items: readonly T[];
  getKey: (item: T) => Key;
  render: (item: T) => ReactNode;
  className?: string;
  itemClassName?: string;
}

/** A list whose rows fold away when they leave, so people see what their action did. */
export function ExitList<T>({ items, getKey, render, className, itemClassName }: ExitListProps<T>) {
  return (
    <ul className={className}>
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <m.li
            key={getKey(item)}
            className={itemClassName}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, overflow: 'hidden' }}
          >
            {render(item)}
          </m.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
