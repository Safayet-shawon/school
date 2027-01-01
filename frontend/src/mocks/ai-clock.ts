/**
 * The clock of the simulated work. The clock of the demonstration stands still, so that records
 * never change by themselves, and a job needs one that runs. Tests move this one by hand.
 */
export const aiClock = { now: () => Date.now() };
