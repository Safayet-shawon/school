/**
 * Fails if a build made with NEXT_PUBLIC_API_MODE=live carries anything from the
 * demo: fictional records in the files of the browser or the server, or a mock address.
 *
 *   NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_DEMO_TOOLS=false pnpm build && pnpm test:live
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const demoOnly = [
  'demo-pass-2026',
  '246810',
  'usr_farhana',
  'Farhana Sultana',
  'ADM-1001',
  'apr_001',
  'Tahmid Rahman',
  'Shirin Rahman',
  'std_rajarbag',
  'apl_rajarbag',
  'GRD-60412',
  'routine-c9',
  'syllabus-mathematics',
  'exm_half',
  'mrk_exm',
  'qpr_1',
  'go to the park every Friday',
  'fee_rajarbag',
  'acc_rajarbag',
  'usr_jahangir',
  'usr_selina',
  'Demo Paper House',
  'itm_rajarbag',
  'A day without electricity',
  'usr_platform_billing',
  'Padma Valley',
  'api/demo/reset',
];
const filesIn = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true }).filter(
    (entry) => entry.isFile() && /\.(js|css|json)$/.test(entry.name),
  );
const files = filesIn('.next/static');
const serverFiles = filesIn('.next/server');
/** The hint below the sign-in field shows this ID as an example. The server holds its words. */
const isExample = (word, entry) => word === 'ADM-1001' && entry.name.startsWith('messages_');
const problems = [];
for (const entry of [...files, ...serverFiles]) {
  const text = readFileSync(join(entry.parentPath, entry.name), 'utf8');
  for (const word of demoOnly) {
    if (text.includes(word) && !isExample(word, entry))
      problems.push(`"${word}" is in ${entry.name}`);
  }
}
const routes = readFileSync('.next/app-path-routes-manifest.json', 'utf8');
if (routes.includes('/api/')) problems.push('A mock API route is part of the build');
if (files.length === 0) problems.push('No browser files were found');
if (serverFiles.length === 0) problems.push('No server files were found');

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.warn(
  `Checked ${files.length} browser files and ${serverFiles.length} server files. No demo data and no mock routes.`,
);
