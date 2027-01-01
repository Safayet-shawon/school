import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { demoCookies } from '@/config/demo';
import type { DemoAccount } from '@/config/demo-accounts';
import { today } from '@/mocks/clock';
import { accountsIn, institutionIn } from '@/mocks/data/sessions';
import { readDataset } from '@/mocks/data/store';
import { signInIdOf, titleOf } from '@/mocks/fixtures/accounts';
import { findInstitution } from '@/mocks/fixtures/institutions';
import { entitled, gated } from '@/mocks/platform/gate';
import { homePath } from '@/platform/session/client';

/** Demo tool, not part of the API contract. Lists the fictional people who can sign in. */
export async function GET(request: NextRequest) {
  const jar = await cookies();
  const wanted = request.nextUrl.searchParams.get('school') ?? jar.get(demoCookies.tenant)?.value;
  const owner = jar.get(demoCookies.data)?.value;
  const { slug } = findInstitution(wanted);
  const data = readDataset(owner, slug);
  const institution = entitled(owner, institutionIn(data));
  // A closed institution, or an operator whose access ended, has nobody who can sign in.
  const accounts = accountsIn(data, today())
    .map((session) => gated(owner, slug, session))
    .filter((session) => session.membership ?? session.platform);
  return Response.json(
    accounts.map((session): DemoAccount => ({
      userId: session.user.id,
      signInId: signInIdOf(session),
      name: session.user.name,
      title: titleOf(session),
      home: homePath(session, institution),
    })),
  );
}
