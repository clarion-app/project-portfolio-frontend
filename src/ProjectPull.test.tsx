import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import {
  PULL_REFUSALS,
  PULL_SETUP_NOTE,
  PULL_STATE_SENTENCES,
  elsewhere,
  hoursAhead,
  noteTime,
  project,
  pullMessage,
  pullResult,
  pulling,
} from './testing/fixtures';
import { formatTimestamp, projectPollingInterval } from './components/formatting';
import { PortfolioProject } from './Project';
import type { ProjectType, PullStateCode } from './types';

const ROUTE = '/clarion-app/project-portfolio/projects/:id';
const SECTION = 'Updates from its upstream';
const EARLIER_RESULT = pullMessage('up_to_date');

/** Script `p` and its pull actions, and open its Project screen. */
function show(p: ProjectType, refusals: Parameters<typeof fakeBackend.pullActions>[1] = {}) {
  fakeBackend.pullActions(p, refusals);
  return renderAtRoute(<PortfolioProject />, ROUTE, `/clarion-app/project-portfolio/projects/${p.id}`);
}

function section() {
  return screen.findByRole('region', { name: SECTION });
}

/** The section's text once it shows `expected` (the section may render before its content settles). */
async function sectionShowing(expected: string): Promise<HTMLElement> {
  const region = await section();
  await waitFor(() => expect(region.textContent).toContain(expected));
  return region;
}

/** The nearest ancestor (or the element itself) whose class names a Bulma colour. */
function styled(element: HTMLElement, colour: 'warning' | 'danger'): Element | null {
  return element.closest(`[class*="${colour}"]`);
}

describe('Pull section: when it is shown', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows the section after the facts and before the actions for a git project held here', async () => {
    show(pulling('up_to_date'));
    const region = await sectionShowing(EARLIER_RESULT);
    const facts = screen.getByRole('region', { name: /facts/i });
    const checkNow = screen.getByRole('button', { name: /check now/i });
    expect(facts.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(region.compareDocumentPosition(checkNow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows no section for a plain project', async () => {
    const p = project({ kind: 'plain', git: null, plain: { newest_mtime: '2026-12-07T09:00:00Z' }, pull: null });
    fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: p });
    renderAtRoute(<PortfolioProject />, ROUTE, `/clarion-app/project-portfolio/projects/${p.id}`);
    await screen.findByRole('button', { name: /check now/i });
    expect(screen.queryByRole('region', { name: SECTION })).toBeNull();
    expect(screen.queryByText(SECTION)).toBeNull();
  });

  it('shows no section for a project held by another node', async () => {
    const p = elsewhere({ pull: null });
    fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: p });
    renderAtRoute(<PortfolioProject />, ROUTE, `/clarion-app/project-portfolio/projects/${p.id}`);
    await screen.findByRole('button', { name: /move here/i });
    expect(screen.queryByRole('region', { name: SECTION })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pull now' })).toBeNull();
  });
});

describe('Pull section: switches and Pull now by state', () => {
  beforeEach(() => fakeBackend.reset());

  it('node off: the state sentence alone, no switch, no Pull now, no setup note, no interval', async () => {
    show(pulling('off_node'));
    const region = await sectionShowing(PULL_STATE_SENTENCES.off_node);
    expect(within(region).queryByRole('checkbox')).toBeNull();
    expect(within(region).queryByRole('button', { name: 'Pull now' })).toBeNull();
    expect(region.textContent).not.toContain(PULL_SETUP_NOTE);
    expect(region.textContent).not.toContain('Pulls at most once every');
    expect(region.textContent).not.toContain(EARLIER_RESULT);
  });

  it.each<[PullStateCode, string]>([
    ['paused', PULL_STATE_SENTENCES.paused],
    ['missing', PULL_STATE_SENTENCES.missing],
    ['off', PULL_STATE_SENTENCES.off],
    ['queued', PULL_STATE_SENTENCES.queued],
    ['pulling', PULL_STATE_SENTENCES.pulling],
  ])('%s: Pull now is hidden, the switch is offered, and the state sentence replaces the earlier result', async (state, sentence) => {
    const p = pulling(state);
    expect(p.pull!.can_pull_now).toBe(false);
    show(p);
    const region = await sectionShowing(sentence);
    expect(within(region).queryByRole('button', { name: 'Pull now' })).toBeNull();
    const toggle = within(region).getByRole('checkbox', { name: 'Pull updates automatically' });
    expect(toggle).toBeEnabled();
    if (state === 'off') expect(toggle).not.toBeChecked();
    else expect(toggle).toBeChecked();
    expect(region.textContent).not.toContain(EARLIER_RESULT);
  });

  it('never pulled: the state sentence, and Pull now offered', async () => {
    show(pulling('never'));
    const region = await sectionShowing(PULL_STATE_SENTENCES.never);
    expect(within(region).getByRole('button', { name: 'Pull now' })).toBeEnabled();
  });

  it.each<PullStateCode>(['pulled', 'up_to_date', 'ahead', 'diverged', 'refused', 'failed', 'stopped', 'interrupted'])(
    '%s: Pull now is offered, enabled, with the result and its time',
    async (state) => {
      const p = pulling(state);
      expect(p.pull!.can_pull_now).toBe(true);
      show(p);
      const region = await sectionShowing(p.pull!.result!.message);
      expect(region.textContent).toContain(formatTimestamp(p.pull!.result!.at));
      expect(within(region).getByRole('button', { name: 'Pull now' })).toBeEnabled();
      expect(within(region).getByRole('checkbox', { name: 'Pull updates automatically' })).toBeChecked();
    },
  );

  it('Pull now queues a pull, is disabled only while its own request runs, then is hidden while queued', async () => {
    const p = pulling('up_to_date');
    const release = fakeBackend.hold('POST', `/projects/${p.id}/pull`);
    show(p);
    const region = await sectionShowing(EARLIER_RESULT);
    const pullNow = within(region).getByRole('button', { name: 'Pull now' });
    expect(pullNow).toBeEnabled();

    await userEvent.click(pullNow);
    await waitFor(() => expect(fakeBackend.calls('POST', `/projects/${p.id}/pull`)).toHaveLength(1));
    await waitFor(() => expect(within(region).getByRole('button', { name: 'Pull now' })).toBeDisabled());
    expect(within(region).getByRole('checkbox', { name: 'Pull updates automatically' })).toBeEnabled();

    await act(async () => release());
    await waitFor(() => expect(region.textContent).toContain(PULL_STATE_SENTENCES.queued));
    await waitFor(() => expect(within(region).queryByRole('button', { name: 'Pull now' })).toBeNull());
  });

  it('the switch is disabled while its own request runs, and Pull now is not', async () => {
    const p = pulling('up_to_date');
    const release = fakeBackend.hold('PUT', `/projects/${p.id}/pulling`);
    show(p);
    const region = await sectionShowing(EARLIER_RESULT);
    const toggle = within(region).getByRole('checkbox', { name: 'Pull updates automatically' });
    expect(toggle).toBeEnabled();

    await userEvent.click(toggle);
    await waitFor(() => expect(fakeBackend.calls('PUT', `/projects/${p.id}/pulling`)).toHaveLength(1));
    expect(fakeBackend.calls('PUT', `/projects/${p.id}/pulling`)[0].body).toEqual({ enabled: false });
    await waitFor(() => expect(within(region).getByRole('checkbox', { name: 'Pull updates automatically' })).toBeDisabled());
    expect(within(region).getByRole('button', { name: 'Pull now' })).toBeEnabled();

    await act(async () => release());
    await waitFor(() => expect(region.textContent).toContain(PULL_STATE_SENTENCES.off));
    const after = within(region).getByRole('checkbox', { name: 'Pull updates automatically' });
    await waitFor(() => expect(after).toBeEnabled());
    expect(after).not.toBeChecked();
  });

  it('switching on sends {enabled:true}', async () => {
    const p = pulling('off');
    show(p);
    const region = await sectionShowing(PULL_STATE_SENTENCES.off);
    await userEvent.click(within(region).getByRole('checkbox', { name: 'Pull updates automatically' }));
    await waitFor(() => expect(fakeBackend.calls('PUT', `/projects/${p.id}/pulling`)).toHaveLength(1));
    expect(fakeBackend.calls('PUT', `/projects/${p.id}/pulling`)[0].body).toEqual({ enabled: true });
  });

  it("a 409 from the switch shows the refusal's sentence", async () => {
    const p = pulling('up_to_date');
    show(p, { pulling: PULL_REFUSALS.not_git });
    const region = await sectionShowing(EARLIER_RESULT);
    await userEvent.click(within(region).getByRole('checkbox', { name: 'Pull updates automatically' }));
    expect(await within(region).findByText(PULL_REFUSALS.not_git.message)).toBeInTheDocument();
  });

  it("a 409 from Pull now shows the refusal's sentence", async () => {
    const p = pulling('up_to_date');
    show(p, { pull: PULL_REFUSALS.pulling_off_node });
    const region = await sectionShowing(EARLIER_RESULT);
    await userEvent.click(within(region).getByRole('button', { name: 'Pull now' }));
    expect(await within(region).findByText(PULL_REFUSALS.pulling_off_node.message)).toBeInTheDocument();
  });
});

describe('Pull section: the result and its details', () => {
  beforeEach(() => fakeBackend.reset());

  it('a result that needs setup reads "Setup needed on this node:" before it, in the warning style', async () => {
    const result = pullResult('credentials_missing');
    expect(result.needs_setup).toBe(true);
    show(pulling('failed', { result, state_message: result.message }));
    const region = await sectionShowing(result.message);
    const text = region.textContent ?? '';
    expect(text).toContain('Setup needed on this node:');
    expect(text.indexOf('Setup needed on this node:')).toBeLessThan(text.indexOf(result.message));
    expect(styled(within(region).getByText(result.message, { exact: false }), 'warning')).not.toBeNull();
  });

  it('a result that does not need setup has no setup line and no warning or danger style', async () => {
    const result = pullResult('unreachable');
    expect(result.needs_setup).toBe(false);
    show(pulling('failed', { result, state_message: result.message }));
    const region = await sectionShowing(result.message);
    expect(region.textContent).not.toContain('Setup needed on this node:');
    const message = within(region).getByText(result.message, { exact: false });
    expect(styled(message, 'warning')).toBeNull();
    expect(styled(message, 'danger')).toBeNull();
  });

  it('diverged is shown in the warning style', async () => {
    const p = pulling('diverged');
    show(p);
    const region = await sectionShowing(p.pull!.result!.message);
    expect(styled(within(region).getByText(p.pull!.result!.message, { exact: false }), 'warning')).not.toBeNull();
  });

  it('interrupted is shown in the danger style', async () => {
    const p = pulling('interrupted');
    show(p);
    const region = await sectionShowing(p.pull!.result!.message);
    expect(styled(within(region).getByText(p.pull!.result!.message, { exact: false }), 'danger')).not.toBeNull();
  });

  it('shows "Last fetched: {time}" with "ahead {a}, behind {b}" when both are known', async () => {
    const p = pulling('diverged', { fetched_at: noteTime(3), ahead: 1, behind: 3 });
    show(p);
    const region = await sectionShowing(`Last fetched: ${formatTimestamp(p.pull!.fetched_at)}`);
    expect(region.textContent).toContain('ahead 1, behind 3');
  });

  it('shows the last fetch without counts when they are not known, and no fetch line before the first fetch', async () => {
    const p = pulling('up_to_date', { fetched_at: noteTime(3), ahead: null, behind: null });
    show(p);
    const region = await sectionShowing(`Last fetched: ${formatTimestamp(p.pull!.fetched_at)}`);
    expect(region.textContent).not.toMatch(/ahead \d+, behind \d+/);

    cleanup();
    fakeBackend.reset();
    show(pulling('never'));
    const never = await sectionShowing(PULL_STATE_SENTENCES.never);
    expect(never.textContent).not.toContain('Last fetched:');
  });

  it('shows "Next attempt: {time}" only while backing off', async () => {
    const next = hoursAhead(4);
    const result = pullResult('unreachable');
    show(pulling('failed', { result, state_message: result.message, backing_off: true, next_attempt_at: next }));
    const region = await sectionShowing(`Next attempt: ${formatTimestamp(next)}`);
    expect(region.textContent).toContain(result.message);

    cleanup();
    fakeBackend.reset();
    show(pulling('up_to_date', { backing_off: false, next_attempt_at: hoursAhead(1) }));
    const calm = await sectionShowing(EARLIER_RESULT);
    expect(calm.textContent).not.toContain('Next attempt:');
  });

  it('shows the interval in effect', async () => {
    show(pulling('up_to_date', { interval_minutes: 90 }));
    await sectionShowing('Pulls at most once every 90 minutes.');
  });

  it('shows the setup note verbatim', async () => {
    show(pulling('up_to_date'));
    const region = await section();
    expect(await within(region).findByText(PULL_SETUP_NOTE)).toBeInTheDocument();
  });
});

describe('Pull section: polling and Check now', () => {
  beforeEach(() => fakeBackend.reset());
  afterEach(() => vi.useRealTimers());

  it('polls every 5 seconds while a pull is queued or running, otherwise as before', () => {
    expect(projectPollingInterval(pulling('queued'))).toBe(5_000);
    expect(projectPollingInterval(pulling('pulling'))).toBe(5_000);
    for (const state of ['never', 'pulled', 'up_to_date', 'failed', 'off', 'off_node', 'paused'] as PullStateCode[]) {
      expect(projectPollingInterval(pulling(state)), state).toBe(30_000);
    }
  });

  it('refetches after 5 seconds while a pull is queued', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const p = pulling('queued');
    show(p);
    await screen.findByRole('heading', { name: p.name });
    const before = fakeBackend.calls('GET', `/projects/${p.id}`).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });
    await waitFor(() => expect(fakeBackend.calls('GET', `/projects/${p.id}`).length).toBeGreaterThan(before));
  });

  it('Check now still calls only projects/{id}/check', async () => {
    const p = pulling('up_to_date');
    fakeBackend.on('POST', `/projects/${p.id}/check`, { status: 202, data: p });
    show(p);
    await sectionShowing(EARLIER_RESULT);
    await userEvent.click(screen.getByRole('button', { name: /check now/i }));
    await waitFor(() => expect(fakeBackend.calls('POST', `/projects/${p.id}/check`)).toHaveLength(1));
    expect(fakeBackend.calls('POST', `/projects/${p.id}/pull`)).toHaveLength(0);
    expect(fakeBackend.calls('PUT', `/projects/${p.id}/pulling`)).toHaveLength(0);
  });
});
