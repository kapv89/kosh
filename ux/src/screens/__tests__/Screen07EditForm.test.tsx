import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { KoshProvider } from '../../store/koshStore';
import { Screen07EditForm } from '../Screen07EditForm';

function getOrderedFieldIds(): string[] {
  return screen
    .getAllByTestId(/^field-card-/)
    .map((el) => el.getAttribute('data-testid')!.replace('field-card-', ''));
}

describe('Screen07EditForm — Drag-and-Drop Field Reordering & Palette Drop', () => {
  it('renders draggable field cards with drag handles', () => {
    render(
      <KoshProvider>
        <Screen07EditForm />
      </KoshProvider>,
    );

    const ids = getOrderedFieldIds();
    expect(ids.length).toBeGreaterThanOrEqual(4);

    for (const id of ids.slice(0, 4)) {
      const card = screen.getByTestId(`field-card-${id}`);
      expect(card).toHaveAttribute('draggable', 'true');
      expect(screen.getByTestId(`drag-handle-${id}`)).toBeInTheDocument();
    }
  });

  it('reorders fields via drag-and-drop and syncs the new order to live .textproto', () => {
    render(
      <KoshProvider>
        <Screen07EditForm />
      </KoshProvider>,
    );

    const initialIds = getOrderedFieldIds();
    const firstId = initialIds[0];
    const thirdId = initialIds[2];

    const firstCard = screen.getByTestId(`field-card-${firstId}`);
    const thirdCard = screen.getByTestId(`field-card-${thirdId}`);

    // Drag first field downward onto third field
    fireEvent.dragStart(firstCard);
    fireEvent.dragOver(thirdCard);
    expect(screen.getByTestId(`drop-indicator-after-${thirdId}`)).toBeInTheDocument();

    fireEvent.drop(thirdCard);
    fireEvent.dragEnd(firstCard);

    const updatedIds = getOrderedFieldIds();
    expect(updatedIds[0]).toBe(initialIds[1]);
    expect(updatedIds[1]).toBe(thirdId);
    expect(updatedIds[2]).toBe(firstId);

    // Verify bidirectional .textproto editor reflects the exact reordered field positions
    const textprotoArea = screen.getByTestId('textproto-editor') as HTMLTextAreaElement;
    const posSecond = textprotoArea.value.indexOf(`id: "${initialIds[1]}"`);
    const posThird = textprotoArea.value.indexOf(`id: "${thirdId}"`);
    const posFirst = textprotoArea.value.indexOf(`id: "${firstId}"`);
    expect(posSecond).toBeGreaterThan(-1);
    expect(posThird).toBeGreaterThan(posSecond);
    expect(posFirst).toBeGreaterThan(posThird);
  });

  it('reorders a field upward via drag-and-drop', () => {
    render(
      <KoshProvider>
        <Screen07EditForm />
      </KoshProvider>,
    );

    const initialIds = getOrderedFieldIds();
    const firstId = initialIds[0];
    const thirdId = initialIds[2];

    const firstCard = screen.getByTestId(`field-card-${firstId}`);
    const thirdCard = screen.getByTestId(`field-card-${thirdId}`);

    // Drag third field upward onto first field
    fireEvent.dragStart(thirdCard);
    fireEvent.dragOver(firstCard);
    expect(screen.getByTestId(`drop-indicator-before-${firstId}`)).toBeInTheDocument();

    fireEvent.drop(firstCard);
    fireEvent.dragEnd(thirdCard);

    const updatedIds = getOrderedFieldIds();
    expect(updatedIds[0]).toBe(thirdId);
    expect(updatedIds[1]).toBe(firstId);
  });

  it('allows dragging a primitive from the Field Palette directly into a target position', () => {
    render(
      <KoshProvider>
        <Screen07EditForm />
      </KoshProvider>,
    );

    const initialIds = getOrderedFieldIds();
    const targetId = initialIds[1];
    const paletteItem = screen.getByTestId('palette-item-email');
    const targetCard = screen.getByTestId(`field-card-${targetId}`);

    fireEvent.dragStart(paletteItem);
    fireEvent.dragOver(targetCard);
    fireEvent.drop(targetCard);
    fireEvent.dragEnd(paletteItem);

    const updatedIds = getOrderedFieldIds();
    expect(updatedIds.length).toBe(initialIds.length + 1);
    expect(updatedIds[1]).toMatch(/^email_/);
  });
});
