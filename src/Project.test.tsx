import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { elsewhere, failed, project, OTHER_NODE } from './testing/fixtures';
import { projectPollingInterval } from './components/formatting';
import { PortfolioProject } from './Project';
import type { ProjectType } from './types';

const ROUTE = '/clarion-app/project-portfolio/projects/:id';

function show(p: ProjectType) {
  fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: p });
  return renderAtRoute(<PortfolioProject />, ROUTE, `/clarion-app/project-portfolio/projects/${p.id}`);
}

describe('Project screen on the holding node', () => {
  beforeEach(() => fakeBackend.reset());
  afterEach(() => vi.useRealTimers());

  it('shows every fact, the directory, the last check and the last change', async () => {
    const p = project({ name: 'alpha' });
    show(p);

    expect(await screen.findByRole('heading', { name: 'alpha' })).toBeInTheDocument();
    const facts = screen.getByRole('region', { name: /facts/i });
    for (const text of ['main', 'Fix parser', '1 ahead, 2 behind', '3 uncommitted files', '4 in 7 days, 19 in 30 days', '812', 'PHP', 'acme/project', 'A project', 'Git repository', 'Active']) {
      expect(within(facts).getByText(text), text).toBeInTheDocument();
    }
    expect(screen.getByText(p.location!.path)).toBeInTheDocument();
    expect(screen.getByText(/last checked/i)).toBeInTheDocument();
    expect(screen.getByText(/last change/i)).toBeInTheDocument();
  });

  it('shows ahead/behind as not available when the upstream has no counts', async () => {
    // An upstream that is configured but gone: has_upstream with null counts.
    const p = project({ git: { ...project().git!, ahead: null, behind: null } });
    show(p);
    const facts = await screen.findByRole('region', { name: /facts/i });
    expect(within(facts).getByText('Not available')).toBeInTheDocument();
    expect(within(facts).queryByText(/0 ahead/)).not.toBeInTheDocument();
  });

  it('shows the check error sentence', async () => {
    show(failed('git_timeout', 'git did not answer within the time limit.'));
    expect(await screen.findByText('git did not answer within the time limit.')).toBeInTheDocument();
  });

  it('renames the project, and shows a refusal', async () => {
    const p = project({ name: 'alpha' });
    fakeBackend.on('PATCH', `/projects/${p.id}`, (r) =>
      (r.body as { name: string }).name.trim() === ''
        ? { status: 422, data: { reason: 'invalid_name', message: 'Enter a name.' } }
        : { status: 200, data: { ...p, name: (r.body as { name: string }).name } },
    );
    show(p);
    const name = await screen.findByRole('textbox', { name: /^name$/i });

    await userEvent.clear(name);
    await userEvent.type(name, 'beta');
    await userEvent.click(screen.getByRole('button', { name: /save name/i }));
    await waitFor(() => expect(fakeBackend.calls('PATCH', `/projects/${p.id}`)).toHaveLength(1));
    expect(fakeBackend.calls('PATCH', `/projects/${p.id}`)[0].body).toEqual({ name: 'beta' });

    await userEvent.clear(name);
    await userEvent.type(name, '   ');
    await userEvent.click(screen.getByRole('button', { name: /save name/i }));
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
  });

  it('checks now, and disables Check now while a check is running', async () => {
    const p = project();
    fakeBackend.on('POST', `/projects/${p.id}/check`, { status: 202, data: p });
    show(p);
    await userEvent.click(await screen.findByRole('button', { name: /check now/i }));
    await waitFor(() => expect(fakeBackend.calls('POST', `/projects/${p.id}/check`)).toHaveLength(1));

    // Unmount the first screen, so its enabled button cannot be the one found.
    cleanup();
    fakeBackend.reset();
    const checking = project({ location: { ...project().location!, checking: true } });
    show(checking);
    expect(await screen.findByRole('button', { name: /check now/i })).toBeDisabled();
  });

  it('pauses, and offers Resume for a paused project', async () => {
    const p = project();
    fakeBackend.on('POST', `/projects/${p.id}/pause`, { status: 200, data: { ...p, paused: true } });
    show(p);
    await userEvent.click(await screen.findByRole('button', { name: /^pause$/i }));
    await waitFor(() => expect(fakeBackend.calls('POST', `/projects/${p.id}/pause`)).toHaveLength(1));

    fakeBackend.reset();
    const paused = project({ paused: true });
    fakeBackend.on('POST', `/projects/${paused.id}/resume`, { status: 202, data: { ...paused, paused: false } });
    show(paused);
    const resume = (await screen.findAllByRole('button', { name: /^resume$/i })).pop()!;
    await userEvent.click(resume);
    await waitFor(() => expect(fakeBackend.calls('POST', `/projects/${paused.id}/resume`)).toHaveLength(1));
  });

  it('removes only after confirmation, then returns to the Portfolio', async () => {
    const p = project();
    fakeBackend.on('DELETE', `/projects/${p.id}`, { status: 204 });
    show(p);
    await userEvent.click(await screen.findByRole('button', { name: /^remove$/i }));
    const dialog = screen.getByRole('dialog');
    expect(fakeBackend.calls('DELETE', `/projects/${p.id}`)).toHaveLength(0);
    expect(within(dialog).getByText(/nothing on disk/i)).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: /^remove project$/i }));
    await waitFor(() => expect(fakeBackend.calls('DELETE', `/projects/${p.id}`)).toHaveLength(1));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('cancelling the dialog removes nothing', async () => {
    const p = project();
    show(p);
    await userEvent.click(await screen.findByRole('button', { name: /^remove$/i }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fakeBackend.calls('DELETE', `/projects/${p.id}`)).toHaveLength(0);
  });

  it('shows "Project not found." for a 404', async () => {
    renderAtRoute(<PortfolioProject />, ROUTE, '/clarion-app/project-portfolio/projects/nope');
    expect(await screen.findByText('Project not found.')).toBeInTheDocument();
  });

  it('offers no scan-interval control', async () => {
    show(project());
    await screen.findByRole('button', { name: /check now/i });
    expect(screen.queryByText(/interval/i)).toBeNull();
  });
});

describe('Project screen on another node', () => {
  beforeEach(() => fakeBackend.reset());

  it('names the holding node, hides the directory and the check actions, offers Rename, Remove and Move here', async () => {
    const p = elsewhere({ name: 'alpha', node_name: 'laptop' });
    show(p);
    expect(await screen.findByText('Checked on node laptop')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /check now/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^pause$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^resume$/i })).toBeNull();
    expect(screen.queryByText(/last checked/i)).toBeNull();
    expect(screen.getByRole('button', { name: /save name/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^remove$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /move here/i })).toBeInTheDocument();
  });

  it('falls back to the first 8 characters of the node id', async () => {
    show(elsewhere({ node_name: null }));
    expect(await screen.findByText(`Checked on node ${OTHER_NODE.slice(0, 8)}`)).toBeInTheDocument();
  });

  it('shows the needs-re-add sentence', async () => {
    show(project({ needs_re_add: true, location: null }));
    expect(await screen.findByText("This node no longer has this project's directory on record. Add the same path again to resume checking.")).toBeInTheDocument();
  });
});

describe('Project polling', () => {
  const at = (requested: string | null, checked: string | null) =>
    project({ location: { ...project().location!, check_requested_at: requested, last_checked_at: checked } });

  it('polls every 5 seconds while a requested check has not finished, otherwise every 30', () => {
    expect(projectPollingInterval(at('2026-12-08T10:00:00Z', null))).toBe(5_000);
    expect(projectPollingInterval(at('2026-12-08T10:00:00Z', '2026-12-08T09:59:00Z'))).toBe(5_000);
    expect(projectPollingInterval(at('2026-12-08T10:00:00Z', '2026-12-08T10:00:05Z'))).toBe(30_000);
    expect(projectPollingInterval(at(null, '2026-12-08T10:00:05Z'))).toBe(30_000);
    expect(projectPollingInterval(elsewhere())).toBe(30_000);
    expect(projectPollingInterval(undefined)).toBe(30_000);
  });

  it('refetches after 5 seconds while a check is pending', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeBackend.reset();
    const p = at('2026-12-08T10:00:00Z', null);
    show(p);
    await screen.findByRole('heading', { name: p.name });
    const before = fakeBackend.calls('GET', `/projects/${p.id}`).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });
    await waitFor(() => expect(fakeBackend.calls('GET', `/projects/${p.id}`).length).toBeGreaterThan(before));
    vi.useRealTimers();
  });
});
