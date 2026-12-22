import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import {
  ELIGIBLE_AT,
  LAST_FAILED_SENTENCE,
  PENDING_SENTENCES,
  described,
  elsewhereDescribed,
  elsewherePending,
  pending,
  pendingReason,
  project,
} from './testing/fixtures';
import { PortfolioProject } from './Project';
import type { ProjectType, SummaryPendingCode } from './types';

const ROUTE = '/clarion-app/project-portfolio/projects/:id';
const SETTINGS_PATH = '/clarion-app/project-portfolio/settings';

function show(p: ProjectType) {
  fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: p });
  return renderAtRoute(<PortfolioProject />, ROUTE, `/clarion-app/project-portfolio/projects/${p.id}`);
}

/** The Description section, labelled by its heading. */
const section = () => screen.findByRole('region', { name: /^description$/i });

function settingsLinksIn(container: HTMLElement): HTMLElement[] {
  return within(container)
    .queryAllByRole('link')
    .filter((a) => a.getAttribute('href') === SETTINGS_PATH);
}

describe('Project screen: the description', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows the text and who wrote it when, after the name', async () => {
    const p = described('A tool that keeps notes in sync.', { name: 'alpha' });
    show(p);
    const region = await section();
    expect(within(region).getByText('A tool that keeps notes in sync.')).toBeInTheDocument();
    expect(within(region).getByText('Written by gpt-4.1-mini, 2 hours ago')).toBeInTheDocument();

    const heading = screen.getByRole('heading', { level: 1, name: 'alpha' });
    expect(heading.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const facts = screen.getByRole('region', { name: /facts/i });
    expect(region.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps the whitespace of the text as given', async () => {
    const text = 'First paragraph.\n\n  Second, indented.';
    show(described(text));
    const region = await section();
    const el = within(region).getByText(text, { normalizer: (s) => s });
    expect(el.textContent).toBe(text);
    expect(['pre-wrap', 'pre-line', 'break-spaces', 'pre']).toContain(getComputedStyle(el).whiteSpace);
  });

  it('says "No description yet." when there is none', async () => {
    show(project());
    expect(within(await section()).getByText('No description yet.')).toBeInTheDocument();
  });

  it('shows no pending tag or reason when nothing is pending', async () => {
    show(described('Up to date.'));
    const region = await section();
    expect(within(region).queryByText('Summary pending')).toBeNull();
    for (const sentence of Object.values(PENDING_SENTENCES)) expect(within(region).queryByText(sentence)).toBeNull();
  });
});

describe('Project screen: why the summary is pending', () => {
  beforeEach(() => fakeBackend.reset());

  const CODES: SummaryPendingCode[] = [
    'assistant_unavailable',
    'no_model',
    'server_gone',
    'limits_zero',
    'in_progress',
    'last_failed',
    'server_backoff',
    'once_an_hour',
    'daily_limit',
    'waiting',
  ];

  it.each(CODES)('%s: the tag and the reason message verbatim', async (code) => {
    show(pending(code));
    const region = await section();
    expect(within(region).getByText('Summary pending')).toBeInTheDocument();
    const message = code === 'last_failed' ? LAST_FAILED_SENTENCE : PENDING_SENTENCES[code];
    expect(within(region).getByText(message, { exact: false })).toBeInTheDocument();
  });

  it('once_an_hour: the message followed by when it is due', async () => {
    show(pending('once_an_hour'));
    const region = await section();
    const due = `Due after ${new Date(ELIGIBLE_AT).toLocaleString()}.`;
    expect(region.textContent).toContain(`${PENDING_SENTENCES.once_an_hour} ${due}`);
  });

  it('shows a stored failure sentence as it was stored', async () => {
    const stored = 'The model server refused or failed the request (HTTP 429).';
    show(project({ summary_pending: true, summary_pending_reason: pendingReason('last_failed', stored) }));
    expect(within(await section()).getByText(stored)).toBeInTheDocument();
  });

  it.each(['no_model', 'server_gone'] as const)('%s: links to Settings', async (code) => {
    show(pending(code));
    expect(settingsLinksIn(await section())).toHaveLength(1);
  });

  it.each(['assistant_unavailable', 'limits_zero', 'waiting', 'once_an_hour'] as const)('%s: no Settings link', async (code) => {
    show(pending(code));
    const region = await section();
    expect(within(region).getByText('Summary pending')).toBeInTheDocument();
    expect(settingsLinksIn(region)).toHaveLength(0);
  });
});

describe('Project screen: on a node that does not hold the project', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows pending with no reason when there is no description', async () => {
    show(elsewherePending({ name: 'remote' }));
    const region = await section();
    expect(within(region).getByText('Summary pending')).toBeInTheDocument();
    expect(within(region).getByText('No description yet.')).toBeInTheDocument();
    for (const sentence of Object.values(PENDING_SENTENCES)) expect(within(region).queryByText(sentence, { exact: false })).toBeNull();
    expect(settingsLinksIn(region)).toHaveLength(0);
  });

  it('shows the description written elsewhere, not pending', async () => {
    show(elsewhereDescribed('Written on the laptop.', { name: 'remote' }));
    const region = await section();
    expect(within(region).getByText('Written on the laptop.')).toBeInTheDocument();
    expect(within(region).getByText('Written by gpt-4.1, 5 hours ago')).toBeInTheDocument();
    expect(within(region).queryByText('Summary pending')).toBeNull();
  });
});

describe('Project screen: polling while a description is being written', () => {
  beforeEach(() => fakeBackend.reset());
  afterEach(() => vi.useRealTimers());

  it('refetches every 5 seconds while the reason is in_progress, and returns to the existing rule after', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const p = pending('in_progress', { name: 'busy' });
    show(p);
    await screen.findByRole('heading', { name: 'busy' });

    const before = fakeBackend.calls('GET', `/projects/${p.id}`).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });
    await waitFor(() => expect(fakeBackend.calls('GET', `/projects/${p.id}`).length).toBeGreaterThan(before));

    // Written: the reason is gone, so the existing 30 s rule applies again.
    fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: { ...p, summary_pending: false, summary_pending_reason: null, description: { text: 'Now written.', produced_at: p.last_change_at, model: 'gpt-4.1-mini' } } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });
    expect(await screen.findByText('Now written.')).toBeInTheDocument();
    const settled = fakeBackend.calls('GET', `/projects/${p.id}`).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11_000);
    });
    expect(fakeBackend.calls('GET', `/projects/${p.id}`).length).toBe(settled);
  });

  it('does not poll every 5 seconds for other reasons', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const p = pending('waiting', { name: 'queued' });
    show(p);
    const region = await section();
    expect(within(region).getByText(PENDING_SENTENCES.waiting)).toBeInTheDocument();
    const before = fakeBackend.calls('GET', `/projects/${p.id}`).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11_000);
    });
    expect(fakeBackend.calls('GET', `/projects/${p.id}`).length).toBe(before);
  });
});
