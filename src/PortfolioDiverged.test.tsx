import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { elsewhere, listOf, project, pulling } from './testing/fixtures';
import { Portfolio } from './Portfolio';
import { PortfolioProject } from './Project';
import type { ProjectType } from './types';

/**
 * The "Diverged: needs you" badge comes from `git.diverged` alone (the
 * backend decides it; the screen does not recompute it from the counts).
 * Its title takes the holding node's pull counts when they are known, else
 * the shared counts.
 */

const BADGE = 'Diverged: needs you';
const title = (behind: number, ahead: number) =>
  `Behind ${behind} and ahead ${ahead} of its upstream; Clarion only fast-forwards.`;

function showList(projects: ProjectType[]) {
  fakeBackend.on('GET', '/projects', listOf(projects));
  return renderAtRoute(<Portfolio />, '/clarion-app/project-portfolio');
}

/** The list item of the project named `name`. */
async function row(name: string): Promise<HTMLElement> {
  return (await screen.findByRole('link', { name })).closest('li') as HTMLElement;
}

describe('Diverged badge on the Portfolio screen', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows on a held project with the shared counts when the pull has not counted yet', async () => {
    const base = project();
    const p = pulling('never', {}, { name: 'held-diverged', git: { ...base.git!, ahead: 1, behind: 2, diverged: true } });
    expect(p.pull!.ahead).toBeNull();
    showList([p]);
    const badge = within(await row('held-diverged')).getByText(BADGE);
    expect(badge).toHaveAttribute('title', title(2, 1));
  });

  it('shows on a project held by another node, with the shared counts', async () => {
    const base = project();
    const p = elsewhere({ name: 'far-diverged', git: { ...base.git!, ahead: 4, behind: 5, diverged: true } });
    showList([p]);
    const badge = within(await row('far-diverged')).getByText(BADGE);
    expect(badge).toHaveAttribute('title', title(5, 4));
  });

  it('uses the at-risk badge style', async () => {
    const base = project();
    const p = elsewhere({ name: 'styled', git: { ...base.git!, ahead: 4, behind: 5, diverged: true } });
    showList([p]);
    expect(within(await row('styled')).getByText(BADGE)).toHaveClass('tag', 'is-warning');
  });

  it('is absent when git.diverged is false, even with counts on both sides', async () => {
    const base = project();
    showList([
      project({ name: 'held-fine', git: { ...base.git!, ahead: 1, behind: 2, diverged: false } }),
      elsewhere({ name: 'far-fine', git: { ...base.git!, ahead: 3, behind: 3, diverged: false } }),
    ]);
    expect(within(await row('held-fine')).queryByText(BADGE)).toBeNull();
    expect(within(await row('far-fine')).queryByText(BADGE)).toBeNull();
  });

  it('shows on a held project whose shared counts still read 0 after a diverged pull, titled from the pull counts', async () => {
    const base = project();
    const p = pulling('diverged', { ahead: 1, behind: 3 }, { name: 'pull-diverged', git: { ...base.git!, ahead: 0, behind: 0, diverged: true } });
    showList([p]);
    const badge = within(await row('pull-diverged')).getByText(BADGE);
    expect(badge).toHaveAttribute('title', title(3, 1));
  });
});

describe('Diverged badge on the Project screen', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows with the title from the pull counts', async () => {
    const base = project();
    const p = pulling('diverged', { ahead: 1, behind: 3 }, { name: 'one-diverged', git: { ...base.git!, ahead: 0, behind: 0, diverged: true } });
    fakeBackend.pullActions(p);
    renderAtRoute(<PortfolioProject />, '/clarion-app/project-portfolio/projects/:id', `/clarion-app/project-portfolio/projects/${p.id}`);
    await screen.findByRole('heading', { name: 'one-diverged' });
    const badge = screen.getByText(BADGE);
    expect(badge).toHaveAttribute('title', title(3, 1));
  });
});
