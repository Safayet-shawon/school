/**
 * A browser refuses `keepalive` once the bodies of all such requests under way pass 64 KiB. The
 * refusal looks like a lost connection. This leaves room for what other code may send.
 */
export const keepaliveBytes = 48 * 1024;

const encoder = new TextEncoder();
let underway = 0;
let large = 0;

const askFirst = (event: BeforeUnloadEvent) => event.preventDefault();

/**
 * Small changes are finished even if the person leaves the page. A large one cannot be, so the
 * browser asks before the page is closed in the middle of it. Call `done` once it was answered.
 */
export function startChange(body: string | undefined) {
  // Counted in bytes: a Bengali letter is three.
  const size = body === undefined ? 0 : encoder.encode(body).length;
  const keepalive = underway + size <= keepaliveBytes;
  if (keepalive) underway += size;
  else if ((large += 1) === 1) window.addEventListener('beforeunload', askFirst);
  return {
    keepalive,
    done() {
      if (keepalive) underway -= size;
      else if ((large -= 1) === 0) window.removeEventListener('beforeunload', askFirst);
    },
  };
}
