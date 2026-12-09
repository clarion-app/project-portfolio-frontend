import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { changeNote, described, listOf, notePending, noteTime, project, withLatestNote } from './testing/fixtures';
import { Portfolio } from './Portfolio';
import type { ProjectType } from './types';

const PATH = '/clarion-app/project-portfolio';

const LONG_NOTE =
  'Five commits reworked the scan. ' +
  'The checker now stops at its time limit and records what it saw before stopping. '.repeat(6) +
  'The end of the note.';

function show(projects: ProjectType[]) {
  fakeBackend.on('GET', '/projects', listOf(projects));
  return renderAtRoute(<Portfolio />, PATH);
}

/** The list item of the project named `name`. */
async function row(name: string): Promise<HTMLElement> {
  const link = await screen.findByRole('link', { name });
  const item = link.closest('li');
  expect(item, `no list item for ${name}`).not.toBeNull();
  return item as HTMLElement;
}

/** The deepest element inside `container` whose whole text (whitespace collapsed) is `text`. */
function byWholeText(container: HTMLElement, text: string): HTMLElement | null {
  const matches = Array.from(container.querySelectorAll<HTMLElement>('*')).filter(
    (el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim() === text,
  );
  return matches.find((el) => !matches.some((other) => other !== el && el.contains(other))) ?? null;
}

/** The CSS line clamp set on an element, however the style was written. */
function lineClamp(el: HTMLElement): string {
  const style = el.style as unknown as Record<string, unknown> & CSSStyleDeclaration;
  return String(
    style.getPropertyValue('-webkit-line-clamp') || style.getPropertyValue('line-clamp') || style['WebkitLineClamp'] || style['lineClamp'] || '',
  );
}

describe('Portfolio: the latest change', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows "Latest change {when}: {text}" under the description, clamped to 2 lines with the full text in the DOM', async () => {
    const note = changeNote({ text: LONG_NOTE, written_at: noteTime(3) });
    show([described('What alpha is.', { name: 'alpha', latest_change_note: note })]);
    const item = await row('alpha');

    const line = byWholeText(item, `Latest change 3 hours ago: ${LONG_NOTE}`);
    expect(line, 'no "Latest change" line').not.toBeNull();
    expect(lineClamp(line!)).toBe('2');

    const description = within(item).getByText('What alpha is.');
    expect(description.compareDocumentPosition(line!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('gives the full date of the note in a title on that line', async () => {
    const note = changeNote({ text: 'Renamed the parser.', written_at: noteTime(26) });
    show([withLatestNote(note, { name: 'alpha' })]);
    const item = await row('alpha');
    const line = byWholeText(item, 'Latest change 1 day ago: Renamed the parser.');
    expect(line, 'no "Latest change" line').not.toBeNull();
    const fullDate = new Date(note.written_at!).toLocaleString();
    const titled = [line!, ...Array.from(line!.querySelectorAll<HTMLElement>('[title]'))].filter(
      (el) => el.getAttribute('title') === fullDate,
    );
    expect(titled.length, `no title "${fullDate}" on the line`).toBeGreaterThan(0);
  });

  it('shows the latest change of a project held by another node too', async () => {
    const note = changeNote({ text: 'Written on the laptop.', written_at: noteTime(5) });
    show([project({ name: 'remote', held_here: false, location: null, node_name: 'laptop', latest_change_note: note })]);
    expect(byWholeText(await row('remote'), 'Latest change 5 hours ago: Written on the laptop.')).not.toBeNull();
  });

  it('shows no latest change line when the project has no note', async () => {
    const note = changeNote({ text: 'Only bravo changed.' });
    show([described('What alpha is.', { name: 'alpha' }), withLatestNote(note, { name: 'bravo' })]);
    await screen.findByText('Only bravo changed.', { exact: false });
    const item = await row('alpha');
    expect(within(item).queryByText(/Latest change/)).toBeNull();
    expect(within(item).queryByText('Only bravo changed.', { exact: false })).toBeNull();
  });
});

describe('Portfolio: Summary pending for an owed note', () => {
  beforeEach(() => fakeBackend.reset());

  it('tags a described project whose note is owed, without the reason', async () => {
    show([notePending('waiting', { name: 'owed' }), described('Up to date.', { name: 'done' })]);
    const owed = await row('owed');
    expect(within(owed).getByText('Summary pending')).toBeInTheDocument();
    expect(within(owed).queryByText(/Waiting for its turn/)).toBeNull();
    expect(within(await row('done')).queryByText('Summary pending')).toBeNull();
  });
});

describe('Portfolio: groups, search and the language filter are unchanged by notes', () => {
  beforeEach(() => fakeBackend.reset());

  it('keeps a project with a note in its activity group', async () => {
    show([
      withLatestNote(changeNote({ text: 'Active note.' }), { name: 'alpha', activity_state: 'active' }),
      withLatestNote(changeNote({ text: 'Dormant note.' }), { name: 'bravo', activity_state: 'dormant' }),
    ]);
    expect(within(await screen.findByRole('region', { name: /^active$/i })).getByText('Active note.', { exact: false })).toBeInTheDocument();
    expect(within(await screen.findByRole('region', { name: /^dormant$/i })).getByText('Dormant note.', { exact: false })).toBeInTheDocument();
  });

  it('does not search the note text', async () => {
    show([withLatestNote(changeNote({ text: 'zebra unicorn' }), { name: 'alpha' }), project({ name: 'bravo' })]);
    expect(await screen.findByText('zebra unicorn', { exact: false })).toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: /search/i });

    await userEvent.type(search, 'unicorn');
    expect(screen.getByText('No projects match.')).toBeInTheDocument();
    expect(screen.queryByText('zebra unicorn', { exact: false })).toBeNull();

    await userEvent.clear(search);
    await userEvent.type(search, 'alpha');
    expect(screen.getByText('zebra unicorn', { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'bravo' })).toBeNull();
  });

  it('filters by language, notes following their rows', async () => {
    show([
      withLatestNote(changeNote({ text: 'The PHP note.' }), { name: 'alpha', languages: ['PHP'] }),
      withLatestNote(changeNote({ text: 'The Go note.' }), { name: 'bravo', languages: ['Go'] }),
    ]);
    await screen.findByText('The PHP note.', { exact: false });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /language/i }), 'Go');
    expect(screen.getByText('The Go note.', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('The PHP note.', { exact: false })).toBeNull();
  });
});
