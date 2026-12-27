'use client';

import { AnimatePresence, LazyMotion, MotionConfig } from 'motion/react';
import * as m from 'motion/react-m';
import type { Key, ReactNode } from 'react';

const loadFeatures = () => import('./features').then((module) => module.default);

interface ExitListProps<T> {
  items: readonly T[];
  getKey: (item: T) => Key;
  render: (item: T) => ReactNode;
  className?: string;
  itemClassName?: string;
}

/**
 * A list whose rows fold away when they leave, so people see what their action did. It brings
 * the animation engine itself, loaded after the first paint, so no other page pays for it.
 */
export function ExitList<T>({ items, getKey, render, className, itemClassName }: ExitListProps<T>) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig
        reducedMotion="user"
        transition={{ type: 'spring', stiffness: 420, damping: 38 }}
      >
        <ul className={className}>
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <m.li
                key={getKey(item)}
                className={itemClassName}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{
                  opacity: 0,
                  height: 0,
                  paddingTop: 0,
                  paddingBottom: 0,
                  overflow: 'hidden',
                }}
              >
                {render(item)}
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      </MotionConfig>
    </LazyMotion>
  );
}
