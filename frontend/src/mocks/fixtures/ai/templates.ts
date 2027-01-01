import type { QuestionKind } from '@/api/types';
import type { Pen } from './writing';

export interface Written {
  text: string;
  /** For multiple choice: the right one first. They are put in order later. */
  options?: string[];
  answer: string;
}

/**
 * One way to write a question. The number makes it another question, and the level a harder one.
 * These are invented for the demonstration. They come from no textbook and no board.
 */
export interface Template {
  chapter: string;
  /** Which topic of the chapter it belongs to. */
  topic: number;
  kind: QuestionKind;
  /** How many different questions it can write. */
  most: number;
  write: (n: number, level: number, pen: Pen) => Written;
}

/** The right number first, then wrong ones that are all different from it and from each other. */
export const choices = (
  right: number,
  wrong: readonly number[],
  show: (value: number) => string,
) => {
  const values = [right];
  for (const value of wrong) if (value > 0 && !values.includes(value)) values.push(value);
  for (let step = 1; values.length < 4; step += 1) {
    if (!values.includes(right + step)) values.push(right + step);
  }
  return values.slice(0, 4).map(show);
};

export const round = (value: number, decimals = 2) => Number(value.toFixed(decimals));
