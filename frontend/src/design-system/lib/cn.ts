import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Tells tailwind-merge that text-body is a size, not a colour. */
const merge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['caption', 'label', 'body', 'lead', 'heading', 'title', 'figure', 'display'],
      radius: ['xs', 'control', 'card', 'panel', 'full'],
      shadow: ['card', 'float'],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
