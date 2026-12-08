import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  BADGE_COLOR_OPTIONS,
  BadgeColorDropdown,
  DataStateDropdown,
} from '../../components/StatusNodePickers';
import { KoshProvider } from '../../store/koshStore';
import { Screen06StatusGraph } from '../Screen06StatusGraph';

describe('StatusNodePickers — Bounded State & Badge Color Dropdowns', () => {
  it('renders a bounded, wrapped custom listbox for Physical Data State so text never overflows the window', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<DataStateDropdown value="UPLOADED" depth={0} onChange={onChange} />);

    const trigger = screen.getByTestId('state-dropdown-trigger');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger.className).toContain('w-full');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const menu = screen.getByTestId('state-dropdown-menu');
    expect(menu).toHaveAttribute('role', 'listbox');
    // Menu must stay strictly bounded to its trigger width (left-0 right-0 w-full max-w-full)
    expect(menu.className).toContain('left-0');
    expect(menu.className).toContain('right-0');
    expect(menu.className).toContain('w-full');
    expect(menu.className).toContain('max-w-full');
    expect(menu.className).toContain('overflow-hidden');

    // Every option description must wrap cleanly instead of extending off-screen
    for (const state of ['DRAFT', 'UPLOADED', 'DOWNLOADED', 'DISCARDED'] as const) {
      const option = within(menu).getByTestId(`state-option-${state}`);
      expect(option).toHaveAttribute('role', 'option');
      expect(option.innerHTML).toContain('whitespace-normal');
      expect(option.innerHTML).toContain('break-words');
    }

    await user.click(within(menu).getByTestId('state-option-DOWNLOADED'));
    expect(onChange).toHaveBeenCalledWith('DOWNLOADED');
    expect(screen.queryByTestId('state-dropdown-menu')).not.toBeInTheDocument();
  });

  it('closes the Physical Data State dropdown on Escape', async () => {
    const user = userEvent.setup();
    render(<DataStateDropdown value="DRAFT" depth={0} onChange={vi.fn()} />);

    await user.click(screen.getByTestId('state-dropdown-trigger'));
    expect(screen.getByTestId('state-dropdown-menu')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('state-dropdown-menu')).not.toBeInTheDocument();
  });

  it('renders a visual color tile beside the trigger and beside every Badge Color option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<BadgeColorDropdown value="blue" onChange={onChange} />);

    const trigger = screen.getByTestId('badge-color-trigger');
    const triggerTile = screen.getByTestId('badge-color-trigger-tile');
    expect(triggerTile).toBeInTheDocument();
    expect(triggerTile).toHaveStyle({ backgroundColor: '#3B82F6' });

    await user.click(trigger);

    const menu = screen.getByTestId('badge-color-menu');
    expect(menu).toHaveAttribute('role', 'listbox');
    expect(menu.className).toContain('left-0');
    expect(menu.className).toContain('right-0');
    expect(menu.className).toContain('w-full');

    const seenColors = new Set<string>();
    for (const opt of BADGE_COLOR_OPTIONS) {
      const optionEl = within(menu).getByTestId(`badge-color-option-${opt.value}`);
      expect(optionEl).toHaveTextContent(opt.label);

      const tileEl = within(optionEl).getByTestId(`badge-color-tile-${opt.value}`);
      expect(tileEl).toBeInTheDocument();
      expect(tileEl).toHaveStyle({ backgroundColor: opt.hex });
      seenColors.add(opt.hex);
    }

    // All 7 color tiles have distinct visual hex colors
    expect(seenColors.size).toBe(BADGE_COLOR_OPTIONS.length);

    await user.click(within(menu).getByTestId('badge-color-option-emerald'));
    expect(onChange).toHaveBeenCalledWith('emerald');
    expect(screen.queryByTestId('badge-color-menu')).not.toBeInTheDocument();
  });
});

describe('Screen06StatusGraph — Integrated Inspector State & Badge Color Flows', () => {
  it('updates StatusNode state to DOWNLOADED via bounded dropdown and unlocks nested sub-graph controls', async () => {
    const user = userEvent.setup();

    render(
      <KoshProvider>
        <Screen06StatusGraph />
      </KoshProvider>,
    );

    // Initial selected node in seedData is Draft Dispatch [DRAFT] (a leaf node)
    expect(screen.getByText(/Leaf Status Node:/i)).toBeInTheDocument();

    // Open custom State dropdown and switch to DOWNLOADED
    await user.click(screen.getByTestId('state-dropdown-trigger'));
    await user.click(screen.getByTestId('state-option-DOWNLOADED'));

    // Switching to DOWNLOADED unlocks Level 1 nested sub-graph authoring
    expect(screen.getByText(/Nested Level 1 Sub-Graph/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Initialize Level 1 Nested Graph/i })).toBeInTheDocument();
  });

  it('updates StatusNode badge color and trigger swatch tile when choosing a color option', async () => {
    const user = userEvent.setup();

    render(
      <KoshProvider>
        <Screen06StatusGraph />
      </KoshProvider>,
    );

    // Initial Draft Dispatch node has color: slate (#64748B)
    expect(screen.getByTestId('badge-color-trigger-tile')).toHaveStyle({
      backgroundColor: '#64748B',
    });

    await user.click(screen.getByTestId('badge-color-trigger'));
    const roseTile = screen.getByTestId('badge-color-tile-rose');
    expect(roseTile).toHaveStyle({ backgroundColor: '#F43F5E' });

    await user.click(screen.getByTestId('badge-color-option-rose'));

    // Trigger swatch tile reflects the newly selected Rose color
    expect(screen.getByTestId('badge-color-trigger-tile')).toHaveStyle({
      backgroundColor: '#F43F5E',
    });
    expect(screen.getByTestId('badge-color-trigger')).toHaveTextContent('Rose');
  });
});
