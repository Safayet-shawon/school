import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import en from '@messages/en.json';
import { LoginForm } from '@/shared/auth/login-form';
import { RecoveryFlow } from '@/shared/auth/recovery-flow';

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  Link: 'a',
}));
vi.mock('next/dynamic', () => ({ default: () => () => null }));

const password = 'correct-horse-7781';
const code = '918273';
const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const problem = (status: number, kind: string, fields?: object) =>
  Response.json({ status, code: kind, title: kind, fields }, { status });

beforeEach(() => vi.stubGlobal('fetch', fetched));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetched.mockReset();
});

function show(page: 'login' | 'recovery') {
  const client = new QueryClient();
  /** Everything React Query has ever been told, and not only what it still holds at the end. */
  const told: string[] = [];
  client
    .getMutationCache()
    .subscribe(({ mutation }) => told.push(JSON.stringify(mutation?.state ?? null)));
  const view = render(
    <NextIntlClientProvider locale="en" timeZone="Asia/Dhaka" messages={en as never}>
      <QueryClientProvider client={client}>
        {page === 'login' ? <LoginForm enabledWorkspaces={['admin']} /> : <RecoveryFlow />}
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return { ...view, client, told };
}
const field = (name: string) => screen.getByLabelText(name, { exact: false, selector: 'input' });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const stored = () =>
  JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]);

async function signIn() {
  await userEvent.type(field(en.Auth.institutionalId), 'ADM-1001');
  await userEvent.type(field(en.Auth.password), password);
  await press(en.Auth.submit);
}

it('sends the password once and leaves it nowhere else', async () => {
  const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((kind) =>
    vi.spyOn(console, kind),
  );
  fetched.mockResolvedValue(
    Response.json({ user: { id: 'usr_1' }, membership: null, permissions: [], roles: [] }),
  );
  const { told } = show('login');
  await signIn();
  await waitFor(() => expect(told.at(-1)).toContain('"success"'));
  expect(fetched).toHaveBeenCalledTimes(1);
  const [url, init] = fetched.mock.calls[0]!;
  expect(JSON.parse(init.body as string)).toEqual({ institutionalId: 'ADM-1001', password });
  expect(url).not.toContain(password);
  expect(told.join()).not.toContain(password);
  expect(stored()).not.toContain(password);
  for (const log of logs) expect(JSON.stringify(log.mock.calls)).not.toContain(password);
});

it('empties a refused password, and keeps one that never arrived', async () => {
  fetched.mockResolvedValueOnce(problem(401, 'invalid_credentials'));
  const { told } = show('login');
  await signIn();
  expect(await screen.findByText(en.Auth.failedTitle)).toBeInTheDocument();
  expect(field(en.Auth.password)).toHaveValue('');
  expect(field(en.Auth.password)).toHaveFocus();
  expect(field(en.Auth.institutionalId)).toHaveValue('ADM-1001');

  fetched.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await userEvent.type(field(en.Auth.password), password);
  await press(en.Auth.submit);
  expect(await screen.findByText(en.Auth.outageTitle)).toBeInTheDocument();
  expect(field(en.Auth.password)).toHaveValue(password);
  expect(told.join()).not.toContain(password);
});

it('does not hold the password back until a connection returns', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  fetched.mockRejectedValue(new TypeError('Failed to fetch'));
  const { told } = show('login');
  await signIn();
  expect(await screen.findByText(en.Auth.outageTitle)).toBeInTheDocument();
  expect(told.join()).not.toContain('"isPaused":true');
});

it('keeps neither the code nor the new password of a recovery', async () => {
  fetched
    .mockResolvedValueOnce(Response.json({ reference: 'ref-1', expiresInMinutes: 10 }))
    .mockResolvedValueOnce(problem(422, 'validation_failed', { code: 'wrong' }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const { told, client } = show('recovery');
  await userEvent.type(field(en.Auth.institutionalId), 'TCH-2041');
  await press(en.Auth.sendCode);
  await userEvent.type(await screen.findByLabelText(en.Auth.code, { exact: false }), code);
  await userEvent.type(field(en.Auth.newPassword), password);
  await press(en.Auth.changePassword);
  expect(await screen.findByText(en.Auth.codeWrong)).toBeInTheDocument();
  await press(en.Auth.changePassword);
  expect(await screen.findByText(en.Auth.changedTitle)).toBeInTheDocument();
  expect(JSON.parse(fetched.mock.calls[2]![1].body as string)).toEqual({
    code,
    newPassword: password,
    reference: 'ref-1',
  });
  expect(told.join()).not.toContain(password);
  expect(told.join()).not.toContain(code);
  expect(stored()).not.toContain(password);
  // The reference of the ticket goes with its page as well.
  await waitFor(() => expect(client.getMutationCache().getAll()).toHaveLength(0));
});

it('stays readable for a password manager', () => {
  show('login');
  expect(field(en.Auth.institutionalId)).toHaveAttribute('autocomplete', 'username');
  expect(field(en.Auth.password)).toHaveAttribute('autocomplete', 'current-password');
  expect(field(en.Auth.password)).toHaveAttribute('name', 'password');
});
