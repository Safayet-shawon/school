import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '@messages/en.json';
import { env } from '@/config/env';
import { keepDraft } from '@/platform/session/drafts';
import { endSession } from '@/platform/session/client';
import { SignOutButton } from '@/shared/auth/sign-out-button';

const replace = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ replace }) }));

const mode = env as { apiMode: string };
const answers = vi.fn<() => Promise<Response>>();
const ended = () => Promise.resolve(new Response(null, { status: 204 }));
const offline = () => Promise.reject(new TypeError('Failed to fetch'));
const status = (code: number) => () => Promise.resolve(new Response('{}', { status: code }));

beforeEach(() => {
  vi.stubGlobal('fetch', answers);
  sessionStorage.clear();
  keepDraft({ context: 'inst-1/usr_1', record: 'r' }, { version: 1, at: Date.now(), value: 'x' });
});
afterEach(() => {
  mode.apiMode = 'live';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  answers.mockReset();
  replace.mockReset();
  document.cookie = 'zs_demo_account=; max-age=0';
});

describe('ending a session of the live API', () => {
  it.each([
    ['ended', ended],
    ['had already ended', status(401)],
  ])('succeeds when the server says it %s', async (_, answer) => {
    answers.mockImplementation(answer);
    await expect(endSession()).resolves.toBeUndefined();
    expect(sessionStorage).toHaveLength(0);
  });

  it.each([
    ['the connection is gone', offline],
    ['the server fails', status(503)],
    ['the request is refused', status(403)],
  ])('fails when %s, and still forgets unsaved work', async (_, answer) => {
    answers.mockImplementation(answer);
    await expect(endSession()).rejects.toThrow();
    expect(sessionStorage).toHaveLength(0);
  });
});

it('always ends the session of the demo, which is only a cookie', async () => {
  mode.apiMode = 'mock';
  document.cookie = 'zs_demo_account=usr_1';
  answers.mockImplementation(offline);
  await expect(endSession()).resolves.toBeUndefined();
  expect(document.cookie).not.toContain('zs_demo_account');
});

describe('the button', () => {
  function show() {
    const client = new QueryClient();
    client.setQueryData(['marks', 'of somebody'], 'secret record');
    client.getMutationCache().build(
      client,
      {},
      {
        status: 'success',
        variables: 'secret change',
        data: undefined,
        error: null,
        failureCount: 0,
        failureReason: null,
        isPaused: false,
        context: undefined,
        submittedAt: 1,
      },
    );
    render(
      <NextIntlClientProvider locale="en" timeZone="Asia/Dhaka" messages={en as never}>
        <QueryClientProvider client={client}>
          <SignOutButton>Leave</SignOutButton>
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    return client;
  }
  const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
  const dialog = () => screen.findByRole('alertdialog', { name: en.Auth.stillSignedInTitle });
  const failed = () =>
    waitFor(() => expect(screen.getByText(en.Auth.signOutFailed)).toBeInTheDocument(), {
      timeout: 5000,
    });

  it('goes to the sign-in page once the server has ended the session', async () => {
    answers.mockImplementation(ended);
    show();
    await press('Leave');
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith('/login'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('tries again by itself, then says the person is still signed in and stays', async () => {
    answers.mockImplementation(offline);
    const client = show();
    await press('Leave');
    await dialog();
    await failed();
    expect(answers).toHaveBeenCalledTimes(2);
    expect(replace).not.toHaveBeenCalled();
    // What was in memory is gone, although the session is not.
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(
      JSON.stringify(
        client
          .getMutationCache()
          .getAll()
          .map(({ state }) => state),
      ),
    ).not.toMatch(/secret/);

    answers.mockImplementation(ended);
    await press(en.Auth.signOutRetry);
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith('/login'));
  });

  it('does not repeat a refusal by itself, and lets the person stay', async () => {
    answers.mockImplementation(status(403));
    show();
    await press('Leave');
    await failed();
    expect(answers).toHaveBeenCalledTimes(1);
    await press(en.Auth.staySignedIn);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(replace).not.toHaveBeenCalled();
  });

  it('fails at once without a connection instead of waiting for one', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    answers.mockImplementation(offline);
    show();
    await press('Leave');
    await failed();
    expect(replace).not.toHaveBeenCalled();
  });

  it('says so when the server takes long', async () => {
    answers.mockImplementation(() => new Promise(() => {}));
    show();
    await press('Leave');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(en.Auth.signOutWaiting)).toBeInTheDocument(), {
      timeout: 4000,
    });
    expect(replace).not.toHaveBeenCalled();
  });
});
