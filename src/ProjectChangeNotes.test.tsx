import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import {
  NOTE_FAILED_SENTENCE,
  NOTE_PENDING_SENTENCES,
  type NotePendingCode,
  changeNote,
  notePending,
  notes,
  noteTime,
  project,
  withLatestNote,
} from './testing/fixtures';
import { PortfolioProject } from './Project';
import type { ChangeKind, ChangeNoteType, ProjectType } from './types';

const ROUTE = '/clarion-app/project-portfolio/projects/:id';

function show(p: ProjectType, list: ChangeNoteType[] = []) {
  fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: p });
  fakeBackend.changeNotes(p.id, list);
  return renderAtRoute(<PortfolioProject />, ROUTE, `/clarion-app/project-portfolio/projects/${p.id}`);
}

/** The Change notes section, labelled by its heading. */
const region = () => screen.findByRole('region', { name: /^change notes$/i });

/** The note texts shown, top to bottom. */
function shownTexts(container: HTMLElement): string[] {
  return within(container)
    .queryAllByText(/^Note \d+ text\.$/)
    .map((el) => el.textContent ?? '');
}

const textsOf = (list: ChangeNoteType[]) => list.map((n) => n.text);

/** Requests for the project's change notes, split by whether they named a page. */
function noteCalls(id: string) {
  const all = fakeBackend.calls('GET', `/projects/${id}/change-notes`);
  return { first: all.filter((r) => !('before' in r.params)), older: all.filter((r) => 'before' in r.params) };
}

const full = (iso: string | null) => new Date(iso!).toLocaleString();

describe('Project screen: the change notes', () => {
  beforeEach(() => fakeBackend.reset());

  it('has its own section headed "Change notes", after the description and before the facts', async () => {
    show(project({ name: 'alpha' }));
    const notesRegion = await region();
    const description = screen.getByRole('region', { name: /^description$/i });
    const facts = screen.getByRole('region', { name: /facts/i });
    expect(description.compareDocumentPosition(notesRegion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(notesRegion.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows each note: its text, when and by which model it was written, the period it covers, and its kind', async () => {
    const note = changeNote({
      text: 'Three commits tightened the time limit.',
      written_at: noteTime(2),
      period_start: noteTime(5),
      period_end: noteTime(2.5),
      model: 'gpt-4.1-mini',
      change_kind: 'commits',
    });
    const p = withLatestNote(note);
    show(p, [note]);

    const r = await region();
    expect(await within(r).findByText('Three commits tightened the time limit.')).toBeInTheDocument();
    expect(
      within(r).getByText(`Written 2 hours ago by gpt-4.1-mini · covers ${full(note.period_start)} – ${full(note.period_end)}`),
    ).toBeInTheDocument();
    const item = within(r).getAllByRole('listitem');
    expect(item).toHaveLength(1);
    expect(within(item[0]).getByText('Commits')).toBeInTheDocument();
    expect(noteCalls(p.id).first.length).toBeGreaterThan(0);
  });

  it('keeps the whitespace of a note as given', async () => {
    const text = 'First line.\n\n  Second, indented.';
    const note = changeNote({ text });
    show(withLatestNote(note), [note]);
    const r = await region();
    const el = await within(r).findByText(text, { normalizer: (s) => s });
    expect(el.textContent).toBe(text);
    expect(['pre-wrap', 'pre-line', 'break-spaces', 'pre']).toContain(getComputedStyle(el).whiteSpace);
  });

  it.each([
    ['commits', 'Commits'],
    ['branch_switched', 'Branch switched'],
    ['history_rewritten', 'History rewritten'],
    ['uncommitted', 'Uncommitted files'],
    ['files', 'Files changed'],
  ] as Array<[ChangeKind, string]>)('labels a %s note "%s"', async (kind, label) => {
    const note = changeNote({ text: `A ${kind} note.`, change_kind: kind });
    show(withLatestNote(note), [note]);
    const r = await region();
    await within(r).findByText(`A ${kind} note.`);
    expect(within(within(r).getByRole('listitem')).getByText(label)).toBeInTheDocument();
  });

  it('shows the notes newest first, as the API orders them', async () => {
    const list = notes(3);
    show(withLatestNote(list[0]), list);
    const r = await region();
    await within(r).findByText('Note 1 text.');
    expect(shownTexts(r)).toEqual(['Note 1 text.', 'Note 2 text.', 'Note 3 text.']);
  });

  it('says "No change notes yet." when there are none', async () => {
    const p = project();
    show(p, []);
    const r = await region();
    expect(await within(r).findByText('No change notes yet.')).toBeInTheDocument();
    expect(within(r).queryByRole('button', { name: 'Show older notes' })).toBeNull();
    expect(noteCalls(p.id).first.length).toBeGreaterThan(0);
  });

  it('says "Loading change notes…" until the notes arrive', async () => {
    const list = notes(2);
    const p = withLatestNote(list[0]);
    const release = fakeBackend.holdChangeNotes(p.id);
    show(p, list);
    const r = await region();
    expect(await within(r).findByText('Loading change notes…')).toBeInTheDocument();
    expect(within(r).queryByText('No change notes yet.')).toBeNull();

    await act(async () => release());
    expect(await within(r).findByText('Note 1 text.')).toBeInTheDocument();
    expect(within(r).queryByText('Loading change notes…')).toBeNull();
  });

  it('says "Change notes could not be loaded." when the request fails, and nothing else', async () => {
    const p = withLatestNote(changeNote());
    fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: p });
    fakeBackend.on('GET', `/projects/${p.id}/change-notes`, { status: 500, data: { message: 'Server Error at 10.0.0.5' } });
    renderAtRoute(<PortfolioProject />, ROUTE, `/clarion-app/project-portfolio/projects/${p.id}`);
    const r = await region();
    expect(await within(r).findByText('Change notes could not be loaded.')).toBeInTheDocument();
    expect(within(r).queryByText('No change notes yet.')).toBeNull();
    expect(r.textContent).not.toContain('10.0.0.5');
  });
});

describe('Project screen: older change notes', () => {
  beforeEach(() => fakeBackend.reset());

  it('"Show older notes" fetches the next page with the cursor and appends it, until the last page', async () => {
    const list = notes(45);
    const p = withLatestNote(list[0]);
    show(p, list);
    const r = await region();
    await within(r).findByText('Note 1 text.');
    expect(shownTexts(r)).toEqual(textsOf(list.slice(0, 20)));

    await userEvent.click(within(r).getByRole('button', { name: 'Show older notes' }));
    await within(r).findByText('Note 40 text.');
    expect(shownTexts(r)).toEqual(textsOf(list.slice(0, 40)));
    const [secondPage] = noteCalls(p.id).older;
    expect(secondPage.params.before).toBe(btoa(`${new Date(list[19].written_at!).toISOString().slice(0, 19).replace('T', ' ')}|${list[19].id}`));

    await userEvent.click(within(r).getByRole('button', { name: 'Show older notes' }));
    await within(r).findByText('Note 45 text.');
    expect(shownTexts(r)).toEqual(textsOf(list));
    expect(noteCalls(p.id).older).toHaveLength(2);
    // The last page: no more button.
    await waitFor(() => expect(within(r).queryByRole('button', { name: 'Show older notes' })).toBeNull());
  });

  it('shows no "Show older notes" when everything fits on one page', async () => {
    const list = notes(20);
    show(withLatestNote(list[0]), list);
    const r = await region();
    await within(r).findByText('Note 20 text.');
    expect(within(r).queryByRole('button', { name: 'Show older notes' })).toBeNull();
  });
});

describe('Project screen: a new note arrives', () => {
  beforeEach(() => fakeBackend.reset());
  afterEach(() => vi.useRealTimers());

  it('refetches the first page when the polled latest note changes, keeping older pages below it without duplicates', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const older = notes(25, 2);
    const p = withLatestNote(older[0], { name: 'busy' });
    show(p, older);
    const r = await region();
    await within(r).findByText('Note 1 text.');
    await userEvent.click(within(r).getByRole('button', { name: 'Show older notes' }));
    await within(r).findByText('Note 25 text.');
    expect(shownTexts(r)).toEqual(textsOf(older));

    // A poll that finds the same latest note fetches no notes again.
    const firstPages = noteCalls(p.id).first.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_500);
    });
    await waitFor(() => expect(fakeBackend.calls('GET', `/projects/${p.id}`).length).toBeGreaterThan(1));
    expect(noteCalls(p.id).first.length).toBe(firstPages);

    // A newer note is written: its page 1 now holds it and the 19 after it.
    const newest = changeNote({ text: 'Note 0 text.', written_at: noteTime(1), period_start: noteTime(2), period_end: noteTime(1.01) });
    const all = [newest, ...older];
    fakeBackend.changeNotes(p.id, all);
    fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: { ...p, latest_change_note: newest } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_500);
    });

    expect(await within(r).findByText('Note 0 text.')).toBeInTheDocument();
    expect(noteCalls(p.id).first.length).toBeGreaterThan(firstPages);
    expect(shownTexts(r)).toEqual(textsOf(all));
  });

  it('shows the first note once the polled project has one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const p = project({ name: 'fresh' });
    show(p, []);
    const r = await region();
    await within(r).findByText('No change notes yet.');

    const first = changeNote({ text: 'Note 1 text.' });
    fakeBackend.changeNotes(p.id, [first]);
    fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: { ...p, latest_change_note: first } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_500);
    });
    expect(await within(r).findByText('Note 1 text.')).toBeInTheDocument();
    expect(within(r).queryByText('No change notes yet.')).toBeNull();
  });
});

describe('Project screen: a change note is pending', () => {
  beforeEach(() => fakeBackend.reset());
  afterEach(() => vi.useRealTimers());

  const CODES: NotePendingCode[] = [
    'assistant_unavailable',
    'no_model',
    'server_gone',
    'limits_zero',
    'in_progress',
    'last_failed',
    'server_backoff',
    'daily_limit',
    'waiting',
  ];

  it.each(CODES)('%s: the Description section shows the note sentence verbatim', async (code) => {
    show(notePending(code));
    const description = await screen.findByRole('region', { name: /^description$/i });
    expect(within(description).getByText('Summary pending')).toBeInTheDocument();
    const sentence = code === 'last_failed' ? NOTE_FAILED_SENTENCE : NOTE_PENDING_SENTENCES[code];
    expect(within(description).getByText(sentence)).toBeInTheDocument();
  });

  it('polls every 5 seconds while a note is being written, and returns to 30 seconds after', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const p = notePending('in_progress', { name: 'writing' });
    show(p, [p.latest_change_note!]);
    await screen.findByRole('heading', { name: 'writing' });

    const before = fakeBackend.calls('GET', `/projects/${p.id}`).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });
    await waitFor(() => expect(fakeBackend.calls('GET', `/projects/${p.id}`).length).toBeGreaterThan(before));

    const written = changeNote({ text: 'The note that was being written.', written_at: noteTime(0) });
    fakeBackend.changeNotes(p.id, [written, p.latest_change_note!]);
    fakeBackend.on('GET', `/projects/${p.id}`, {
      status: 200,
      data: { ...p, latest_change_note: written, summary_pending: false, summary_pending_reason: null },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });
    expect(await within(await region()).findByText('The note that was being written.')).toBeInTheDocument();
    const settled = fakeBackend.calls('GET', `/projects/${p.id}`).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11_000);
    });
    expect(fakeBackend.calls('GET', `/projects/${p.id}`).length).toBe(settled);
  });
});
