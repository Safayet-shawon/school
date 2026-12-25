type Listener = () => void;

const listeners = new Set<Listener>();

/** The API layer reports an ended session here; the shell decides where to go. */
export const sessionEvents = {
  onExpired(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  expired() {
    for (const listener of listeners) listener();
  },
};
