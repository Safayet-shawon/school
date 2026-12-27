import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, it } from 'vitest';
import en from '@messages/en.json';
import administration from '@messages/administration/en.json';
import planning from '@messages/academic-planning/en.json';
import teaching from '@messages/teaching/en.json';
import { useErrorText } from '@/shared/forms/use-error-text';

const Words = ({ code, register }: { code: string; register?: boolean }) => (
  <p>{useErrorText(register ? 'Teaching.errors' : undefined)(code)}</p>
);

/** The areas a teacher's pages carry together, where the same code can have two meanings. */
const show = (code: string, register?: boolean) =>
  render(
    <NextIntlClientProvider
      locale="en"
      timeZone="Asia/Dhaka"
      messages={{ ...en, Admin: administration, Planning: planning, Teaching: teaching } as never}
    >
      <Words code={code} register={register} />
    </NextIntlClientProvider>,
  );

it.each([
  ['duplicate', administration.errors.duplicate, teaching.errors.duplicate],
  ['twice', planning.errors.twice, teaching.errors.twice],
  ['range', planning.errors.range, teaching.errors.range],
])('says "%s" in the words of the form, and of a register only there', (code, form, register) => {
  const { unmount } = show(code);
  expect(screen.getByText(form)).toBeInTheDocument();
  unmount();
  show(code, true);
  expect(screen.getByText(register)).toBeInTheDocument();
});
