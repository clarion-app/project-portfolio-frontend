import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { HOSTED_SERVER, listOf, modelTest, pendingReason, project, settingsSet } from './testing/fixtures';
import { Portfolio } from './Portfolio';
import { PortfolioSettings } from './PortfolioSettings';
import { PortfolioProject } from './Project';

/**
 * Descriptions, model names, server names, reason messages and test messages
 * reach the screens only as React text: no markup, no markdown, no link.
 */
const HOSTILE = '<script>alert(1)</script> [x](javascript:alert(1)) **bold** <img src=x onerror=alert(1)>';

function nothingInjected() {
  expect(document.body.querySelector('script')).toBeNull();
  expect(document.body.querySelector('img')).toBeNull();
  expect(document.body.querySelector('strong')).toBeNull();
  expect(document.body.querySelector('a[href^="javascript"]')).toBeNull();
  expect(document.body.querySelector('[onerror]')).toBeNull();
}

const hostileProject = project({
  name: 'hostile',
  description: { text: HOSTILE, produced_at: '2026-12-08T10:00:00Z', model: HOSTILE },
  summary_pending: true,
  summary_pending_reason: pendingReason('last_failed', HOSTILE),
});

describe('description text is plain text', () => {
  beforeEach(() => fakeBackend.reset());

  it('on the Portfolio screen', async () => {
    fakeBackend.on('GET', '/projects', listOf([hostileProject]));
    renderAtRoute(<Portfolio />, '/clarion-app/project-portfolio');
    const item = (await screen.findByRole('link', { name: 'hostile' })).closest('li') as HTMLElement;
    expect(within(item).getByText(HOSTILE)).toBeInTheDocument();
    nothingInjected();
  });

  it('on the Project screen: text, model and reason message', async () => {
    fakeBackend.on('GET', `/projects/${hostileProject.id}`, { status: 200, data: hostileProject });
    renderAtRoute(<PortfolioProject />, '/clarion-app/project-portfolio/projects/:id', `/clarion-app/project-portfolio/projects/${hostileProject.id}`);
    const region = await screen.findByRole('region', { name: /^description$/i });
    // The text and the reason message, each on its own.
    expect(within(region).getAllByText(HOSTILE)).toHaveLength(2);
    expect(within(region).getByText(`Written by ${HOSTILE}`, { exact: false })).toBeInTheDocument();
    nothingInjected();
  });

  it('on the Settings screen: server name, model name and test message', async () => {
    const settings = settingsSet({
      servers: [{ id: HOSTED_SERVER, name: HOSTILE, models: [HOSTILE, 'gpt-4.1'] }],
    });
    settings.setting = { ...settings.setting!, server_name: HOSTILE, model: HOSTILE };
    fakeBackend.analysisSettings(settings, {
      latestTest: modelTest('failed', { server_name: HOSTILE, model: HOSTILE, message: HOSTILE }),
    });
    renderAtRoute(<PortfolioSettings />, '/clarion-app/project-portfolio/settings');

    expect(await screen.findByText(`Analysis model: ${HOSTILE} · ${HOSTILE}`, { exact: false })).toBeInTheDocument();
    // The server option and the model option.
    expect(screen.getAllByRole('option').filter((o) => o.textContent === HOSTILE)).toHaveLength(2);
    // The test message on its own.
    expect(screen.getByText(HOSTILE, { selector: ':not(option)' })).toBeInTheDocument();
    nothingInjected();
  });
});
