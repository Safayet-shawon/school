import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Button } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { Input, PasswordInput } from '@/design-system/components/input';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { Pagination } from '@/design-system/components/pagination';

it('connects a field’s label, hint and error to its input', () => {
  render(
    <Field label="Roll" hint="1 to 99" error="Too high" required>
      <Input />
    </Field>,
  );
  const input = screen.getByLabelText('Roll');
  expect(input).toBeInvalid();
  expect(input).toHaveAccessibleDescription('Too high 1 to 99');
  expect(screen.getByRole('alert')).toHaveTextContent('Too high');
});

it('shows and hides a password', async () => {
  render(
    <Field label="Password">
      <PasswordInput showLabel="Show" hideLabel="Hide" />
    </Field>,
  );
  const input = screen.getByLabelText('Password');
  expect(input).toHaveAttribute('type', 'password');
  await userEvent.click(screen.getByRole('button', { name: 'Show' }));
  expect(input).toHaveAttribute('type', 'text');
  expect(screen.getByRole('button', { name: 'Hide' })).toBeInTheDocument();
});

it('ignores presses while a button is loading', async () => {
  const onClick = vi.fn();
  render(
    <Button loading onClick={onClick}>
      Save
    </Button>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Save' }), { pointerEventsCheck: 0 });
  expect(onClick).not.toHaveBeenCalled();
});

it('keeps a confirmation open until the parent closes it', async () => {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title="Remove?"
      description="Gone"
      confirmLabel="Remove"
      cancelLabel="Keep"
      onConfirm={onConfirm}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
  expect(onConfirm).toHaveBeenCalledOnce();
  expect(onOpenChange).not.toHaveBeenCalled();
});

it('stops paging at the first and last page', () => {
  render(
    <Pagination
      page={2}
      pageSize={6}
      total={9}
      onPageChange={() => {}}
      summary={(from, to, total) => `${from}-${to}/${total}`}
      labels={{ nav: 'Pages', previous: 'Back', next: 'Next' }}
    />,
  );
  expect(screen.getByText('7-9/9')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
});
