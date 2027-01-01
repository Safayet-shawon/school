import type { DragEvent } from 'react';

/** A subject from the strip above the week, or a lesson that already has a place in it. */
export interface Carried {
  subjectId?: string;
  entryId?: string;
}

const dragType = 'application/x-lesson';

/**
 * What is on its way in this window. Not every browser hands on a type of our own: WebKit on
 * Windows offers text, links and HTML only, so the week could not tell a lesson from a file.
 */
let carried: Carried | null = null;

export function pickUp(event: DragEvent, what: Carried, effect: 'copy' | 'move') {
  carried = what;
  event.dataTransfer.setData(dragType, JSON.stringify(what));
  event.dataTransfer.effectAllowed = effect;
}

/** Called when a drag ends and when something is put down, so nothing stays in hand. */
export const letGo = () => {
  carried = null;
};

export const holdsLesson = (event: DragEvent) =>
  carried !== null || event.dataTransfer.types.includes(dragType);

export function putDown(event: DragEvent): Carried | null {
  const sent = event.dataTransfer.getData(dragType);
  const what = sent ? (JSON.parse(sent) as Carried) : carried;
  letGo();
  return what;
}
