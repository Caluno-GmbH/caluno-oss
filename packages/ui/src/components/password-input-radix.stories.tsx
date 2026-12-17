import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { PasswordInput } from '@/components/password-input';

/**
 * A password field with a show/hide toggle. The toggle is at least 44px wide
 * so it is easy to hit on a phone.
 */
const meta = {
  title: 'ui/radix/PasswordInput',
  component: PasswordInput,
  tags: ['autodocs'],
  args: {
    wrapperClassName: 'w-96',
    placeholder: 'Password',
    showPasswordLabel: 'Show password',
    hidePasswordLabel: 'Hide password',
    disabled: false,
  },
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof PasswordInput>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = {
  args: { disabled: true },
};

/**
 * Clicking the toggle reveals the password and flips the accessible name.
 */
export const Reveal: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByPlaceholderText('Password');
    await userEvent.type(input, 'secret');
    await expect(input).toHaveAttribute('type', 'password');

    await userEvent.click(
      canvas.getByRole('button', { name: 'Show password' }),
    );

    await expect(input).toHaveAttribute('type', 'text');
    await expect(
      canvas.getByRole('button', { name: 'Hide password' }),
    ).toBeVisible();
  },
};
