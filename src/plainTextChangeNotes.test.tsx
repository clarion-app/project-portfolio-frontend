import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { changeNote, listOf, noteTime, withLatestNote } from './testing/fixtures';
import { Portfolio } from './Portfolio';
import { PortfolioProject } from './Project';

/**
 * Change note texts and model names reach the screens only as React text:
 * no markup, no markdown, no link.
 */
const HOSTILE = '<script>alert(1)</script> [x](javascript:alert(1)) **bold** <img src=x onerror=alert(1)>';

function nothingInjected() {
  expect(document.body.querySelector('script')).toBeNull();
  expect(document.body.querySelector('img')).toBeNull();
  expect(document.body.querySelector('strong')).toBeNull();
  expect(document.body.querySelector('a[href^="javascript"]')).toBeNull();
  expect(document.body.querySelector('[onerror]')).toBeNull();
}

const hostileNote = changeNote({ text: HOSTILE, model: HOSTILE, written_at: noteTime(2) });
const hostileProject = withLatestNote(hostileNote, { name: 'hostile' });

describe('change note text is plain text', () => {
  beforeEach(() => fakeBackend.reset());

  it('on the Portfolio screen: the latest change line', async () => {
    fakeBackend.on('GET', '/projects', listOf([hostileProject]));
    renderAtRoute(<Portfolio />, '/clarion-app/project-portfolio');
    const item = (await screen.findByRole('link', { name: 'hostile' })).closest('li') as HTMLElement;
    expect(item.textContent).toContain(`Latest change 2 hours ago: ${HOSTILE}`);
    nothingInjected();
  });

  it('on the Project screen: the note text and its model', async () => {
    fakeBackend.on('GET', `/projects/${hostileProject.id}`, { status: 200, data: hostileProject });
    fakeBackend.changeNotes(hostileProject.id, [hostileNote]);
    renderAtRoute(<PortfolioProject />, '/clarion-app/project-portfolio/projects/:id', `/clarion-app/project-portfolio/projects/${hostileProject.id}`);
    const region = await screen.findByRole('region', { name: /^change notes$/i });
    expect(await within(region).findByText(HOSTILE)).toBeInTheDocument();
    expect(within(region).getByText(`Written 2 hours ago by ${HOSTILE} · covers`, { exact: false })).toBeInTheDocument();
    nothingInjected();
  });
});
