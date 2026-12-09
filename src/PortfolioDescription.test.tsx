import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import {
  UNAVAILABLE_SENTENCE,
  described,
  elsewhereDescribed,
  elsewherePending,
  listOf,
  pending,
  project,
} from './testing/fixtures';
import { Portfolio } from './Portfolio';
import type { AnalysisModelMeta, ProjectType } from './types';

const PATH = '/clarion-app/project-portfolio';
const SETTINGS_PATH = '/clarion-app/project-portfolio/settings';

const BANNER_UNSET = 'No analysis model is chosen on this node, so project descriptions are pending. Choose one in Settings.';
const BANNER_SERVER_GONE = 'The chosen model server no longer exists on this node. Choose another in Settings.';
const BANNERS = [BANNER_UNSET, BANNER_SERVER_GONE, UNAVAILABLE_SENTENCE];

const LONG_TEXT =
  'A self-hosted assistant platform split into packages. ' +
  'Each package is its own repository with its own tests, and the host loads them through a manifest. '.repeat(8) +
  'The end of the description.';

function show(projects: ProjectType[], analysisModel: AnalysisModelMeta = 'set') {
  fakeBackend.on('GET', '/projects', listOf(projects, true, analysisModel));
  return renderAtRoute(<Portfolio />, PATH);
}

/** The list item of the project named `name`. */
async function row(name: string): Promise<HTMLElement> {
  const link = await screen.findByRole('link', { name });
  const item = link.closest('li');
  expect(item, `no list item for ${name}`).not.toBeNull();
  return item as HTMLElement;
}

function settingsLinks(): HTMLElement[] {
  return screen.queryAllByRole('link').filter((a) => a.getAttribute('href') === SETTINGS_PATH);
}

/** The element whose whole text content is `text` (the deepest one), so a sentence split by a link is still found. */
function byWholeText(text: string): HTMLElement | null {
  const matches = Array.from(document.body.querySelectorAll<HTMLElement>('*')).filter(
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

describe('Portfolio: descriptions', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows the description under the name, clamped to 3 lines with the full text in the DOM', async () => {
    show([described(LONG_TEXT, { name: 'alpha' })]);
    const item = await row('alpha');
    const text = within(item).getByText(LONG_TEXT);
    expect(text).toBeInTheDocument();
    expect(lineClamp(text)).toBe('3');
  });

  it('shows a description held by another node too', async () => {
    show([elsewhereDescribed('Kept on the laptop.', { name: 'remote' })]);
    expect(within(await row('remote')).getByText('Kept on the laptop.')).toBeInTheDocument();
  });

  it('shows no description line for a project without one', async () => {
    show([project({ name: 'bare' }), described('Only this one has text.', { name: 'alpha' })]);
    await screen.findByText('Only this one has text.');
    expect(within(await row('bare')).queryByText('Only this one has text.')).toBeNull();
  });
});

describe('Portfolio: Summary pending', () => {
  beforeEach(() => fakeBackend.reset());

  it('tags a project whose summary is pending, here or on another node', async () => {
    show([pending('waiting', { name: 'here' }), elsewherePending({ name: 'there' })]);
    expect(within(await row('here')).getByText('Summary pending')).toBeInTheDocument();
    expect(within(await row('there')).getByText('Summary pending')).toBeInTheDocument();
  });

  it('shows no tag for a paused or missing project (the API says it is not pending), or a described one', async () => {
    show([
      pending('waiting', { name: 'waiting' }),
      project({ name: 'paused', paused: true }),
      project({ name: 'missing', missing: true }),
      described('Done.', { name: 'done' }),
    ]);
    expect(within(await row('waiting')).getByText('Summary pending')).toBeInTheDocument();
    for (const name of ['paused', 'missing', 'done']) {
      expect(within(await row(name)).queryByText('Summary pending'), name).toBeNull();
    }
  });

  it('does not show the reason on the Portfolio row', async () => {
    show([pending('waiting', { name: 'here' })]);
    const item = await row('here');
    expect(within(item).getByText('Summary pending')).toBeInTheDocument();
    expect(within(item).queryByText(/Waiting for its turn/)).toBeNull();
  });
});

describe('Portfolio: Settings link and analysis model banner', () => {
  beforeEach(() => fakeBackend.reset());

  it('has a Settings link in the header and no banner when a model is set', async () => {
    show([project({ name: 'alpha' })], 'set');
    await row('alpha');
    expect(settingsLinks()).toHaveLength(1);
    for (const sentence of BANNERS) expect(byWholeText(sentence), sentence).toBeNull();
  });

  it('shows the unset banner with a link to Settings', async () => {
    show([project({ name: 'alpha' })], 'unset');
    await row('alpha');
    expect(byWholeText(BANNER_UNSET)).not.toBeNull();
    // The header link plus the banner's own.
    expect(settingsLinks()).toHaveLength(2);
  });

  it('shows the server-gone banner', async () => {
    show([project({ name: 'alpha' })], 'server_gone');
    await row('alpha');
    expect(byWholeText(BANNER_SERVER_GONE)).not.toBeNull();
    expect(byWholeText(BANNER_UNSET)).toBeNull();
  });

  it('shows the assistant-unavailable banner', async () => {
    show([project({ name: 'alpha' })], 'unavailable');
    await row('alpha');
    expect(byWholeText(UNAVAILABLE_SENTENCE)).not.toBeNull();
    expect(byWholeText(BANNER_UNSET)).toBeNull();
  });

  it('shows the banner and the Settings link on an empty portfolio too', async () => {
    show([], 'unset');
    await screen.findByText('No projects yet. Add a directory to start.');
    expect(byWholeText(BANNER_UNSET)).not.toBeNull();
    expect(settingsLinks().length).toBeGreaterThan(0);
  });
});

describe('Portfolio: groups, search and the language filter are unchanged', () => {
  beforeEach(() => fakeBackend.reset());

  it('keeps described projects in their activity groups', async () => {
    show([
      described('Active text.', { name: 'alpha', activity_state: 'active' }),
      described('Dormant text.', { name: 'bravo', activity_state: 'dormant' }),
    ]);
    expect(within(await screen.findByRole('region', { name: /^active$/i })).getByText('Active text.')).toBeInTheDocument();
    expect(within(await screen.findByRole('region', { name: /^dormant$/i })).getByText('Dormant text.')).toBeInTheDocument();
  });

  it('does not search the description', async () => {
    show([described('zebra unicorn', { name: 'alpha' }), project({ name: 'bravo' })]);
    expect(await screen.findByText('zebra unicorn')).toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: /search/i });

    await userEvent.type(search, 'unicorn');
    expect(screen.getByText('No projects match.')).toBeInTheDocument();
    expect(screen.queryByText('zebra unicorn')).toBeNull();

    await userEvent.clear(search);
    await userEvent.type(search, 'alpha');
    expect(screen.getByText('zebra unicorn')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'bravo' })).toBeNull();
  });

  it('filters by language, descriptions following their rows', async () => {
    show([
      described('The PHP one.', { name: 'alpha', languages: ['PHP'] }),
      described('The Go one.', { name: 'bravo', languages: ['Go'] }),
    ]);
    await screen.findByText('The PHP one.');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /language/i }), 'Go');
    expect(screen.getByText('The Go one.')).toBeInTheDocument();
    expect(screen.queryByText('The PHP one.')).toBeNull();
  });
});
