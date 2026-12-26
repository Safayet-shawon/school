type SessionEvent = 'expired' | 'changed' | 'access';
type Listener = (event: SessionEvent) => void;

const listeners = new Set<Listener>();

/** The API layer reports an ended or changed session here; the shell decides what to do. */
export const sessionEvents = {
  listen(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  emit(event: SessionEvent) {
    for (const listener of listeners) listener(event);
  },
};
