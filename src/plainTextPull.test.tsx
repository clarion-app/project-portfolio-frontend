import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { pullResult, pulling } from './testing/fixtures';
import { PortfolioProject } from './Project';
import type { ProjectType } from './types';

/**
 * Pull result and state sentences reach the Project screen only as React
 * text: no markup, no markdown, no link. (A result message can carry
 * redacted git text, which the remote partly controls.)
 */
const HOSTILE = '<img src=x onerror=alert(1)> [x](javascript:y) **b** <script>alert(1)</script>';

function nothingInjected() {
  expect(document.body.querySelector('img')).toBeNull();
  expect(document.body.querySelector('a')).toBeNull();
  expect(document.body.querySelector('script')).toBeNull();
  expect(document.body.querySelector('strong')).toBeNull();
  expect(document.body.querySelector('[onerror]')).toBeNull();
}

async function showAndFind(p: ProjectType): Promise<HTMLElement> {
  fakeBackend.pullActions(p);
  renderAtRoute(<PortfolioProject />, '/clarion-app/project-portfolio/projects/:id', `/clarion-app/project-portfolio/projects/${p.id}`);
  const region = await screen.findByRole('region', { name: 'Updates from its upstream' });
  await waitFor(() => expect(region.textContent).toContain(HOSTILE));
  return region;
}

describe('pull text is plain text', () => {
  beforeEach(() => fakeBackend.reset());

  it('a result message', async () => {
    const result = pullResult('fetch_failed', `Not pulled: the fetch failed: ${HOSTILE}`);
    await showAndFind(pulling('failed', { result, state_message: result.message }));
    nothingInjected();
  });

  it('a result message that needs setup', async () => {
    const result = { ...pullResult('credentials_missing'), message: HOSTILE };
    await showAndFind(pulling('failed', { result, state_message: HOSTILE }));
    nothingInjected();
  });

  it('a state message', async () => {
    await showAndFind(pulling('queued', { state_message: HOSTILE }));
    nothingInjected();
  });

  it("a state message when the node's pulling is off", async () => {
    await showAndFind(pulling('off_node', { state_message: HOSTILE }));
    nothingInjected();
  });
});
