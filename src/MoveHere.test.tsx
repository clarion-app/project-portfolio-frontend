import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { elsewhere, failed, listOf, NO_ALLOWED_LOCATIONS_SENTENCE, OUTSIDE_ALLOWED_SENTENCE, project, THIS_NODE } from './testing/fixtures';
import { PortfolioProject } from './Project';
import type { ProjectType } from './types';

const ROUTE = '/clarion-app/project-portfolio/projects/:id';

function show(p: ProjectType) {
  fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: p });
  return renderAtRoute(<PortfolioProject />, ROUTE, `/clarion-app/project-portfolio/projects/${p.id}`);
}

const pathField = () => screen.findByRole('textbox', { name: /directory path on this node/i });

describe('Move here', () => {
  beforeEach(() => fakeBackend.reset());

  it('moves a project held elsewhere and then shows the held-here view', async () => {
    const p = elsewhere({ name: 'alpha' });
    const moved: ProjectType = {
      ...project({ id: p.id, name: 'alpha', node_id: THIS_NODE }),
      location: { ...project().location!, path: '/srv/code/alpha', check_requested_at: '2026-12-08T10:00:00Z', last_checked_at: null },
    };
    fakeBackend.on('POST', `/projects/${p.id}/move`, (r) => {
      fakeBackend.on('GET', `/projects/${p.id}`, { status: 200, data: moved });
      return { status: 202, data: moved };
    });
    show(p);

    expect(await screen.findByText(/checked from this node/i)).toBeInTheDocument();
    await userEvent.type(await pathField(), '/srv/code/alpha');
    await userEvent.click(screen.getByRole('button', { name: /^move here$/i }));

    await waitFor(() => expect(fakeBackend.calls('POST', `/projects/${p.id}/move`)).toHaveLength(1));
    expect(fakeBackend.calls('POST', `/projects/${p.id}/move`)[0].body).toEqual({ path: '/srv/code/alpha' });
    expect(await screen.findByRole('button', { name: /check now/i })).toBeInTheDocument();
    expect(screen.getByText('/srv/code/alpha')).toBeInTheDocument();
  });

  it('shows a refusal verbatim and leaves the project view unchanged', async () => {
    const p = elsewhere({ name: 'alpha', node_name: 'laptop' });
    const sentence = 'That directory is already added on this node.';
    fakeBackend.on('POST', `/projects/${p.id}/move`, { status: 422, data: { reason: 'already_added', message: sentence } });
    show(p);

    await userEvent.type(await pathField(), '/srv/code/taken');
    await userEvent.click(screen.getByRole('button', { name: /^move here$/i }));

    expect(await screen.findByText(sentence)).toBeInTheDocument();
    expect(screen.getByText('Checked on node laptop')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /check now/i })).toBeNull();
  });

  it('is offered for a project that needs re-adding here', async () => {
    show(project({ needs_re_add: true, location: null }));
    expect(await pathField()).toBeInTheDocument();
  });

  it('is disabled with the setup sentence when adding is not enabled', async () => {
    fakeBackend.on('GET', '/projects', listOf([], false));
    show(elsewhere());
    expect(await screen.findByText(NO_ALLOWED_LOCATIONS_SENTENCE)).toBeInTheDocument();
    expect(await pathField()).toBeDisabled();
    expect(screen.getByRole('button', { name: /^move here$/i })).toBeDisabled();
    expect(document.body.textContent ?? '').not.toMatch(/PROJECT_PORTFOLIO_/);
  });

  it('shows the outside-allowed refusal verbatim', async () => {
    const p = elsewhere({ name: 'alpha' });
    fakeBackend.on('POST', `/projects/${p.id}/move`, { status: 422, data: { reason: 'outside_allowed', message: OUTSIDE_ALLOWED_SENTENCE } });
    show(p);

    await userEvent.type(await pathField(), '/etc/elsewhere');
    await userEvent.click(screen.getByRole('button', { name: /^move here$/i }));

    expect(await screen.findByText(OUTSIDE_ALLOWED_SENTENCE)).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(/PROJECT_PORTFOLIO_/);
  });
});

describe('Change directory on the holding node', () => {
  beforeEach(() => fakeBackend.reset());

  it('is collapsed behind a toggle for a healthy project', async () => {
    show(project());
    const toggle = await screen.findByRole('button', { name: /change directory/i });
    expect(screen.queryByRole('textbox', { name: /directory path on this node/i })).toBeNull();
    await userEvent.click(toggle);
    expect(await pathField()).toBeInTheDocument();
    expect(screen.getByText(/renamed or moved on this node/i)).toBeInTheDocument();
  });

  it('is expanded when the project is missing', async () => {
    show(project({ missing: true }));
    expect(await pathField()).toBeInTheDocument();
  });

  it('is expanded when the directory was relocated', async () => {
    show(failed('relocated', 'The directory was replaced by a link.'));
    expect(await pathField()).toBeInTheDocument();
  });

  it('shows the already-held-here sentence for the same directory', async () => {
    const p = project({ missing: true });
    const sentence = 'This project is already held by this node at that directory.';
    fakeBackend.on('POST', `/projects/${p.id}/move`, { status: 409, data: { reason: 'already_held_here', message: sentence } });
    show(p);
    await userEvent.type(await pathField(), p.location!.path);
    await userEvent.click(screen.getByRole('button', { name: /^move here$/i }));
    expect(await screen.findByText(sentence)).toBeInTheDocument();
  });
});
