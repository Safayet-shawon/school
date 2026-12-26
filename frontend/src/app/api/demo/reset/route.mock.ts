import { cookies } from 'next/headers';
import { demoCookies } from '@/config/demo';
import { resetDatasets } from '@/mocks/data/store';

/** Demo tool, not part of the API contract. Puts this browser's records back to the start. */
export async function POST() {
  resetDatasets((await cookies()).get(demoCookies.data)?.value);
  return new Response(null, { status: 204 });
}
