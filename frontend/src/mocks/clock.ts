import { demoNow } from './fixtures/school';

/** The demo's fixed time. Tests move it to see what happens when a date arrives. */
export const clock = { now: demoNow };

export const today = () => clock.now.slice(0, 10);
