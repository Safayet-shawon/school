import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { demoCookies } from '@/config/demo';
import type { DemoAccount } from '@/config/demo-accounts';
import { today } from '@/mocks/clock';
import { accountsIn, institutionIn } from '@/mocks/data/sessions';
import { readDataset } from '@/mocks/data/store';
import { signInIdOf, titleOf } from '@/mocks/fixtures/accounts';
import { findInstitution } from '@/mocks/fixtures/institutions';
import { homePath } from '@/platform/session/client';

/** Demo tool, not part of the API contract. Lists the fictional people who can sign in. */
export async function GET(request: NextRequest) {
  const jar = await cookies();
  const wanted = request.nextUrl.searchParams.get('school') ?? jar.get(demoCookies.tenant)?.value;
  const data = readDataset(jar.get(demoCookies.data)?.value, findInstitution(wanted).slug);
  const institution = institutionIn(data);
  return Response.json(
    accountsIn(data, today()).map((session): DemoAccount => ({
      userId: session.user.id,
      signInId: signInIdOf(session),
      name: session.user.name,
      title: titleOf(session),
      home: homePath(session, institution),
    })),
  );
}
