import React, { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KoshProvider, useKosh } from '../../store/koshStore';
import { Screen05FormDashboard } from '../Screen05FormDashboard';
import { Screen06StatusGraph } from '../Screen06StatusGraph';
import { Screen07EditForm } from '../Screen07EditForm';
import { Screen10Record } from '../Screen10Record';
import { Screen11StatusChangeModal } from '../Screen11StatusChangeModal';
import type { ScreenId } from '../../types/kosh';

const NavigationBoot: React.FC<{
  screen: ScreenId;
  formId?: string;
  recordId?: string;
}> = ({ screen: targetScreen, formId, recordId }) => {
  const { navigate } = useKosh();
  useEffect(() => {
    navigate(targetScreen, { formId, recordId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
};

const ActiveScreenHarness: React.FC = () => {
  const { activeScreen } = useKosh();
  return (
    <>
      {activeScreen === 'form_dashboard' && <Screen05FormDashboard />}
      {activeScreen === 'record' && <Screen10Record />}
      <Screen11StatusChangeModal />
    </>
  );
};

describe('Antigravity Knowledge Integration — formv2, Code Guardrail, Lazy Resources & Transition-Attached Provenance', () => {
  it('Screen 6: attaches a companion form to a transition edge and enforces Companies Act Rule 3(1) offline guard on Books-of-Account forms', async () => {
    const user = userEvent.setup();
    render(
      <KoshProvider>
        <Screen06StatusGraph />
      </KoshProvider>,
    );

    // Click the "Gate-Out Clearance" edge label in the SVG graph
    const edgeLabel = screen.getByText(/Gate-Out Clearance/i);
    await user.click(edgeLabel);

    const attachedSelect = screen.getByTestId('edge-attached-form-select') as HTMLSelectElement;
    // Pre-seeded to form_customs
    expect(attachedSelect.value).toBe('form_customs');
    expect(screen.queryByTestId('books-offline-guard-notice')).not.toBeInTheDocument();

    // Switch attached form to form_ledger (isBooksOfAccountForm: true)
    await user.selectOptions(attachedSelect, 'form_ledger');

    // Companies Act Rule 3(1) guard notice appears and disables offline execution
    expect(screen.getByTestId('books-offline-guard-notice')).toBeInTheDocument();
  });

  it('Screen 7: adding a Code Snippet field displays the mandatory passive-data guardrail and updates .textproto', async () => {
    const user = userEvent.setup();
    render(
      <KoshProvider>
        <Screen07EditForm />
      </KoshProvider>,
    );

    await user.click(screen.getByTestId('palette-item-code'));

    const guardrail = screen.getByTestId('code-field-guardrail');
    expect(guardrail).toBeInTheDocument();
    expect(guardrail).toHaveTextContent(/never executed/i);
    expect(guardrail).toHaveTextContent(/Form Hooks/i);

    const textproto = screen.getByTestId('textproto-editor') as HTMLTextAreaElement;
    expect(textproto.value).toContain('type: CODE');
    expect(textproto.value).toContain('code_language:');
  });

  it('Screen 5: automatically surfaces provenance pill only on companion records and navigates to parent record on click', async () => {
    const user = userEvent.setup();
    render(
      <KoshProvider>
        <NavigationBoot screen="form_dashboard" formId="form_customs" />
        <ActiveScreenHarness />
      </KoshProvider>,
    );

    const pill = await screen.findByTestId('provenance-pill-CUS-2026-0888');
    expect(pill).toHaveTextContent('TRIP-2026-0888');
    expect(pill).toHaveTextContent('Gate-Out Clearance');

    // Click provenance pill -> navigates directly to parent record TRIP-2026-0888
    await user.click(pill);
    expect(await screen.findByText('TRIP-2026-0888')).toBeInTheDocument();
    expect(screen.queryByTestId('transition-origin-banner')).not.toBeInTheDocument();
  });

  it('Screen 10: renders transitionOrigin banner & passive code notice on companion CUS-2026-0888, forward companion link on TRIP-2026-0888, and lazy ResourceId fetch on BOL-9940', async () => {
    const user = userEvent.setup();
    render(
      <KoshProvider>
        <NavigationBoot screen="record" formId="form_customs" recordId="CUS-2026-0888" />
        <ActiveScreenHarness />
      </KoshProvider>,
    );

    // 1. Companion record shows engine-managed transitionOrigin banner
    const originBanner = await screen.findByTestId('transition-origin-banner');
    expect(originBanner).toHaveTextContent('TRIP-2026-0888');
    expect(originBanner).toHaveTextContent('Gate-Out Clearance');

    // 2. Companion record's code field renders passive-data-only guardrail
    const codeNotice = screen.getByTestId('record-code-passive-notice');
    expect(codeNotice).toHaveTextContent(/Passive Data Snippet/i);
    expect(codeNotice).toHaveTextContent(/Never executed/i);

    // 3. Clicking "Open Source Record" navigates to parent TRIP-2026-0888
    await user.click(within(originBanner).getByRole('button', { name: /Open Source Record/i }));
    expect(await screen.findByText('TRIP-2026-0888')).toBeInTheDocument();
    expect(screen.queryByTestId('transition-origin-banner')).not.toBeInTheDocument();

    // 4. Parent TRIP-2026-0888 Audit tab shows forward attached-record link back to CUS-2026-0888
    await user.click(screen.getByRole('button', { name: /^Audit$/i }));
    const forwardLink = await screen.findByTestId('attached-record-link-CUS-2026-0888');
    expect(forwardLink).toHaveTextContent('Customs Clearance Log');
    expect(forwardLink).toHaveTextContent('CUS-2026-0888');
  });

  it('Screen 10: lazy ResourceId field on BOL-9940 materializes Uint8Array bytes on demand from Primary', async () => {
    const user = userEvent.setup();
    render(
      <KoshProvider>
        <NavigationBoot screen="record" formId="form_bol" recordId="BOL-9940" />
        <ActiveScreenHarness />
      </KoshProvider>,
    );

    const resourceCard = await screen.findByTestId('lazy-resource-cdsco_clearance');
    expect(resourceCard).toHaveTextContent('res://mundra-hq-primary/blobs/cdsco-gj-2026-8841.pdf');
    expect(resourceCard).toHaveTextContent('ResourceId (Peer Chain · Lazy)');
    expect(screen.queryByTestId('lazy-resource-loaded-cdsco_clearance')).not.toBeInTheDocument();

    await user.click(
      within(resourceCard).getByRole('button', { name: /Fetch Uint8Array from Primary/i }),
    );
    expect(screen.getByTestId('lazy-resource-loaded-cdsco_clearance')).toHaveTextContent(
      /Streamed Uint8Array/i,
    );
  });

  it('Screen 11: pre-fills attached companion form, enforces required fields atomically, and commits companion with transitionOrigin', async () => {
    const user = userEvent.setup();
    render(
      <KoshProvider>
        <NavigationBoot screen="record" formId="form_linehaul" recordId="TRIP-2026-0879" />
        <ActiveScreenHarness />
      </KoshProvider>,
    );

    // Open Screen 11 directly on the Gate-Out Clearance edge
    const gateOutBtn = await screen.findByRole('button', { name: /Gate-Out Clearance/i });
    await user.click(gateOutBtn);

    const attachedSection = await screen.findByTestId('attached-form-section');
    expect(attachedSection).toHaveTextContent('Attached Companion Form: Customs Clearance Log');
    expect(attachedSection).toHaveTextContent('required');

    // Verify prefillFieldMap auto-populated icegate_ref from TRIP-2026-0879's icegate_seal
    const icegateInput = screen.getByTestId('attached-field-icegate_ref') as HTMLInputElement;
    expect(icegateInput.value).toBe('IG-MUNDRA-98110');

    // Submitting without required duty_inr triggers atomic SAVEPOINT rollback
    await user.click(screen.getByRole('button', { name: /Confirm Transition/i }));
    expect(screen.getByText(/MISSING_ATTACHED_FORM_FIELD/i)).toBeInTheDocument();

    // Fill required duty_inr and commit atomically
    await user.type(screen.getByTestId('attached-field-duty_inr'), '52000');
    await user.click(screen.getByRole('button', { name: /Confirm Transition/i }));

    // Modal closes and TRIP-2026-0879 Audit tab shows the newly created companion record link
    expect(screen.queryByTestId('attached-form-section')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Audit$/i }));
    const createdCard = await screen.findByTestId(/^attached-record-link-CUS-2026-/);
    expect(createdCard).toHaveTextContent('Customs Clearance Log');

    // Clicking "Open Companion" navigates to the newly created companion with engine-managed transitionOrigin
    await user.click(within(createdCard).getByRole('button', { name: /Open Companion/i }));
    const newBanner = await screen.findByTestId('transition-origin-banner');
    expect(newBanner).toHaveTextContent('TRIP-2026-0879');
    expect(newBanner).toHaveTextContent('Gate-Out Clearance');
  });
});
