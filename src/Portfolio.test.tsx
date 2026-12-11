import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { elsewhere, failed, listOf, project, NO_ALLOWED_LOCATIONS_SENTENCE, OTHER_NODE, OUTSIDE_ALLOWED_SENTENCE } from './testing/fixtures';
import { Portfolio } from './Portfolio';

const PATH = '/clarion-app/project-portfolio';

function show(projects: ReturnType<typeof project>[], addingEnabled = true) {
  fakeBackend.on('GET', '/projects', listOf(projects, addingEnabled));
  return renderAtRoute(<Portfolio />, PATH);
}

/** The section for a group, by its heading (once the list has loaded). */
function group(name: RegExp) {
  return screen.findByRole('region', { name });
}

describe('Portfolio screen', () => {
  beforeEach(() => fakeBackend.reset());
  afterEach(() => vi.useRealTimers());

  it('groups projects by activity state, then "Not checked yet", hiding empty groups', async () => {
    show([
      project({ name: 'alpha', activity_state: 'active' }),
      project({ name: 'bravo', activity_state: 'dormant' }),
      project({ name: 'charlie', activity_state: null }),
    ]);

    expect(within(await group(/^active$/i)).getByText('alpha')).toBeInTheDocument();
    expect(within(await group(/^dormant$/i)).getByText('bravo')).toBeInTheDocument();
    expect(within(await group(/^not checked yet$/i)).getByText('charlie')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^quiet$/i })).toBeNull();

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Active', 'Dormant', 'Not checked yet']);
  });

  it('links each name to its Project screen', async () => {
    const p = project({ name: 'alpha' });
    show([p]);
    const link = await screen.findByRole('link', { name: 'alpha' });
    expect(link).toHaveAttribute('href', `/clarion-app/project-portfolio/projects/${p.id}`);
  });

  it('searches name, manifest name, description and directory name, ignoring case', async () => {
    show([
      project({ name: 'alpha', directory_name: 'alpha-dir', manifest: { kind: 'npm', name: 'acme/ui', description: 'Widgets' } }),
      project({ name: 'bravo', directory_name: 'bravo-dir', manifest: { kind: 'composer', name: 'acme/api', description: 'Billing' } }),
      project({ name: 'charlie', directory_name: 'SECRET-dir', manifest: null }),
    ]);
    await screen.findByText('alpha');
    const search = screen.getByRole('searchbox', { name: /search/i });

    await userEvent.type(search, 'WIDGET');
    expect(screen.getByText('alpha')).toBeInTheDocument();
    expect(screen.queryByText('bravo')).toBeNull();

    await userEvent.clear(search);
    await userEvent.type(search, 'acme/API');
    expect(screen.getByText('bravo')).toBeInTheDocument();
    expect(screen.queryByText('alpha')).toBeNull();

    await userEvent.clear(search);
    await userEvent.type(search, 'secret');
    expect(screen.getByText('charlie')).toBeInTheDocument();
    expect(screen.queryByText('bravo')).toBeNull();
  });

  it('filters by language, offering the union of the listed languages', async () => {
    show([
      project({ name: 'alpha', languages: ['PHP', 'TypeScript'] }),
      project({ name: 'bravo', languages: ['Go'] }),
    ]);
    await screen.findByText('alpha');
    const filter = screen.getByRole('combobox', { name: /language/i });
    const options = within(filter).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['All languages', 'Go', 'PHP', 'TypeScript']);

    await userEvent.selectOptions(filter, 'Go');
    expect(screen.getByText('bravo')).toBeInTheDocument();
    expect(screen.queryByText('alpha')).toBeNull();
  });

  it('shows the state badges, naming the holding node or its id', async () => {
    show([
      project({ name: 'paused-one', paused: true }),
      project({ name: 'missing-one', missing: true }),
      failed('git_timeout', 'git did not answer in time.', { name: 'failed-one' }),
      project({ name: 'risky-one', at_risk: true }),
      elsewhere({ name: 'named-elsewhere', node_name: 'laptop' }),
      elsewhere({ name: 'unnamed-elsewhere', node_name: null }),
      elsewhere({ name: 'failed-elsewhere' }),
    ]);
    const row = async (name: string) => (await screen.findByText(name)).closest('li') as HTMLElement;

    expect(within(await row('paused-one')).getByText('Paused')).toBeInTheDocument();
    expect(within(await row('missing-one')).getByText('Missing')).toBeInTheDocument();
    expect(within(await row('failed-one')).getByText('Check failed')).toBeInTheDocument();
    expect(within(await row('risky-one')).getByText('At risk')).toBeInTheDocument();
    expect(within(await row('named-elsewhere')).getByText('On node laptop')).toBeInTheDocument();
    expect(within(await row('unnamed-elsewhere')).getByText(`On node ${OTHER_NODE.slice(0, 8)}`)).toBeInTheDocument();
    // A check error is per node: not shown for a project held elsewhere.
    expect(within(await row('failed-elsewhere')).queryByText('Check failed')).toBeNull();
    expect(within(await row('paused-one')).queryByText('At risk')).toBeNull();
  });

  it('offers no Move action, scan-interval control or directory browser', async () => {
    show([elsewhere({ name: 'alpha' }), project({ name: 'bravo' })]);
    await screen.findByText('alpha');
    expect(screen.queryByRole('button', { name: /move/i })).toBeNull();
    expect(screen.queryByText(/interval/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /browse/i })).toBeNull();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it('adds a project and clears the field on success', async () => {
    const added = project({ name: 'new-one' });
    fakeBackend.on('POST', '/projects', { status: 201, data: added });
    show([]);
    await screen.findByText(/no projects yet/i); // the list (and its meta) has loaded
    const field = screen.getByRole('textbox', { name: /directory path/i });

    await userEvent.type(field, '/home/dev/code/new-one');
    await userEvent.click(screen.getByRole('button', { name: /add project/i }));

    await waitFor(() => expect(fakeBackend.calls('POST', '/projects')).toHaveLength(1));
    expect(fakeBackend.calls('POST', '/projects')[0].body).toEqual({ path: '/home/dev/code/new-one' });
    await waitFor(() => expect(field).toHaveValue(''));
  });

  it('shows an add refusal sentence verbatim and keeps the typed path', async () => {
    const sentence = OUTSIDE_ALLOWED_SENTENCE;
    fakeBackend.on('POST', '/projects', { status: 422, data: { reason: 'outside_allowed', message: sentence } });
    show([]);
    await screen.findByText(/no projects yet/i); // the list (and its meta) has loaded
    const field = screen.getByRole('textbox', { name: /directory path/i });

    await userEvent.type(field, '/etc');
    await userEvent.click(screen.getByRole('button', { name: /add project/i }));

    expect(await screen.findByText(sentence)).toBeInTheDocument();
    expect(field).toHaveValue('/etc');
  });

  it('disables adding with the setup sentence when adding is not enabled', async () => {
    show([], false);
    expect(await screen.findByText(NO_ALLOWED_LOCATIONS_SENTENCE)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /directory path/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /add project/i })).toBeDisabled();
    expect(document.body.textContent ?? '').not.toMatch(/PROJECT_PORTFOLIO_/);
  });

  it('polls the list every 30 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    show([project({ name: 'alpha' })]);
    await screen.findByText('alpha');
    const before = fakeBackend.calls('GET', '/projects').length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(29_000);
    });
    expect(fakeBackend.calls('GET', '/projects').length).toBe(before);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    await waitFor(() => expect(fakeBackend.calls('GET', '/projects').length).toBe(before + 1));
  });
});
