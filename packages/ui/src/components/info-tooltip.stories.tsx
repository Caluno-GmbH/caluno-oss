import type { Meta, StoryObj } from '@storybook/react-vite';
import { RepeatIcon } from 'lucide-react';
import { InfoTooltip } from '@/components/info-tooltip';

const meta: Meta<typeof InfoTooltip> = {
  title: 'ui/InfoTooltip',
  component: InfoTooltip,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    label: 'Wiederkehrender Einsatz: An Werktagen',
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <InfoTooltip {...args}>
      <RepeatIcon aria-hidden className="size-4 text-muted-foreground" />
    </InfoTooltip>
  ),
};
