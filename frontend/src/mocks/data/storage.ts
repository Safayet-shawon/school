import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

export interface Storage {
  read(owner: string, slug: string): string | null;
  write(owner: string, slug: string, content: string): void;
  clear(owner: string): void;
}

const month = 30 * 24 * 60 * 60 * 1000;

/** One folder for each browser and one file for each school in it. */
export function fileStorage(root: string): Storage {
  const folder = (owner: string) => join(/* turbopackIgnore: true */ root, owner);

  /** Data nobody has changed for a month belongs to a visitor whose cookie has expired. */
  const dropAbandoned = () => {
    for (const owner of readdirSync(root)) {
      try {
        const path = folder(owner);
        if (Date.now() - statSync(path).mtimeMs > month) rmSync(path, { recursive: true });
      } catch {
        // Another request may have removed it first.
      }
    }
  };

  return {
    read(owner, slug) {
      try {
        return readFileSync(join(folder(owner), `${slug}.json`), 'utf8');
      } catch {
        return null;
      }
    },
    write(owner, slug, content) {
      mkdirSync(folder(owner), { recursive: true });
      const target = join(folder(owner), `${slug}.json`);
      // Written beside the old file and then swapped, so a crash cannot leave half a file.
      writeFileSync(`${target}.tmp`, content);
      renameSync(`${target}.tmp`, target);
      dropAbandoned();
    },
    clear(owner) {
      rmSync(folder(owner), { recursive: true, force: true });
    },
  };
}

export function memoryStorage(): Storage {
  const files = new Map<string, string>();
  return {
    read: (owner, slug) => files.get(`${owner}/${slug}`) ?? null,
    write: (owner, slug, content) => void files.set(`${owner}/${slug}`, content),
    clear: (owner) => {
      for (const key of files.keys()) if (key.startsWith(`${owner}/`)) files.delete(key);
    },
  };
}
