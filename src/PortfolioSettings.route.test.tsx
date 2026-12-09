import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { screen, waitFor } from '@testing-library/react';

/**
 * <PortfolioSettings /> through the route package.json declares for it: the
 * host renders a route element with no props, so the component must take
 * none, must still render its screen, and must load the node's setting.
 */

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { settingsSet } from './testing/fixtures';

const exportsOfIndex: Record<string, unknown> = await import('./index');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf-8'));
const routes: Array<{ path: string; element: string }> = pkg.customFields?.clarion?.routes ?? [];

/** The manifest's route whose element is <PortfolioSettings />. */
function settingsRoute(): { path: string; component: React.ComponentType } {
  const route = routes.find((r) => /^<\s*PortfolioSettings\s*\/>$/.test(r.element));
  expect(route, 'package.json declares no route for <PortfolioSettings />').toBeDefined();
  const component = exportsOfIndex['PortfolioSettings'];
  expect(typeof component, 'PortfolioSettings is not exported from index.ts').toBe('function');
  return { path: route!.path, component: component as React.ComponentType };
}

describe('PortfolioSettings via its declared route', () => {
  beforeEach(() => fakeBackend.reset());

  it('is declared at /clarion-app/project-portfolio/settings and exported as a component taking no props', () => {
    const { path: routePath, component } = settingsRoute();
    expect(routePath).toBe('/clarion-app/project-portfolio/settings');
    expect((component as (...args: unknown[]) => unknown).length).toBe(0);
  });

  it('renders the screen with no props and loads the analysis model setting', async () => {
    fakeBackend.analysisSettings(settingsSet());
    const { path: routePath, component: PortfolioSettings } = settingsRoute();
    renderAtRoute(<PortfolioSettings />, routePath);

    expect(screen.getByRole('heading', { name: /^portfolio settings$/i })).toBeInTheDocument();
    await waitFor(() => expect(fakeBackend.calls('GET', '/settings/analysis-model').length).toBeGreaterThan(0));
    expect(await screen.findByText(/^Analysis model: Hosted · gpt-4\.1-mini, changed /)).toBeInTheDocument();
  });
});
