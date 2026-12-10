import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { listOf, project } from './testing/fixtures';
import { Portfolio } from './Portfolio';
import { PortfolioProject } from './Project';

/** Text from disk reaches the screens only as React text (FR-025, FC "Text from disk"). */
const IMG = '<img src=x onerror=alert(1)>';
const SCRIPT = '<script>alert(2)</script>';
const CONTROL = 'tab\u0007bell';

const hostile = project({
  name: IMG,
  directory_name: 'dir',
  languages: [SCRIPT],
  manifest: { kind: 'npm', name: SCRIPT + ' pkg', description: CONTROL + IMG },
  git: { ...project().git!, branch: SCRIPT + '-branch', last_commit_subject: IMG + ' subject' },
});

function noInjectedElements(container: HTMLElement) {
  expect(container.querySelector('img')).toBeNull();
  expect(container.querySelector('script')).toBeNull();
}

describe('text from disk is plain text', () => {
  beforeEach(() => fakeBackend.reset());

  it('on the Portfolio screen', async () => {
    fakeBackend.on('GET', '/projects', listOf([hostile]));
    const { container } = renderAtRoute(<Portfolio />, '/clarion-app/project-portfolio');
    expect(await screen.findByText(IMG)).toBeInTheDocument();
    expect(screen.getAllByText(SCRIPT, { exact: false }).length).toBeGreaterThan(0);
    noInjectedElements(container);
  });

  it('on the Project screen', async () => {
    fakeBackend.on('GET', `/projects/${hostile.id}`, { status: 200, data: hostile });
    const { container } = renderAtRoute(<PortfolioProject />, '/clarion-app/project-portfolio/projects/:id', `/clarion-app/project-portfolio/projects/${hostile.id}`);
    expect(await screen.findByRole('heading', { name: IMG })).toBeInTheDocument();
    expect(screen.getByText(IMG + ' subject')).toBeInTheDocument();
    expect(screen.getByText(SCRIPT + '-branch')).toBeInTheDocument();
    expect(screen.getByText(CONTROL + IMG)).toBeInTheDocument();
    noInjectedElements(container);
  });
});
