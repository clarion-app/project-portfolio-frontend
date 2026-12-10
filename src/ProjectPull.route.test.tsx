import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Pulling through the manifest's Project route, as the host mounts it: the
 * element named in package.json, taken from index.ts's exports and rendered
 * with no props. Proves the screen shows the pull section and that both
 * pull mutations are reachable from it (a slice endpoint no screen calls is
 * dead code).
 */

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { pulling } from './testing/fixtures';

const exportsOfIndex: Record<string, unknown> = await import('./index');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf-8'));
const routes: Array<{ path: string; element: string }> = pkg.customFields?.clarion?.routes ?? [];

/** The manifest route whose path has an `:id` (the Project screen) and the component it names. */
function projectRoute(): { path: string; Component: React.ComponentType } {
  const route = routes.find((r) => r.path.endsWith('/:id'));
  expect(route, 'no manifest route with an :id').toBeDefined();
  const name = /^<\s*(\w+)\s*\/>$/.exec(route!.element)?.[1];
  expect(name, `cannot read the element of ${route!.path}`).toBeDefined();
  const Component = exportsOfIndex[name!];
  expect(typeof Component, `${name} is not exported from index.ts`).toBe('function');
  return { path: route!.path, Component: Component as React.ComponentType };
}

function mount() {
  const { path: routePath, Component } = projectRoute();
  const p = pulling('up_to_date', {}, { id: 'abc-123', name: 'routed-project' });
  fakeBackend.pullActions(p);
  renderAtRoute(<Component />, routePath, routePath.replace(':id', 'abc-123'));
  return p;
}

describe('Pulling via the manifest Project route', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows the pull section with the last result, mounted with no props', async () => {
    const p = mount();
    await screen.findByRole('heading', { name: 'routed-project' });
    const section = await screen.findByRole('region', { name: 'Updates from its upstream' });
    expect(within(section).getByText(p.pull!.result!.message, { exact: false })).toBeInTheDocument();
  });

  it('toggling the switch sends PUT /projects/abc-123/pulling with {enabled:false}', async () => {
    mount();
    const section = await screen.findByRole('region', { name: 'Updates from its upstream' });
    const toggle = await within(section).findByRole('checkbox', { name: 'Pull updates automatically' });
    expect(toggle).toBeChecked();

    await userEvent.click(toggle);

    await waitFor(() => expect(fakeBackend.calls('PUT', '/projects/abc-123/pulling')).toHaveLength(1));
    expect(fakeBackend.calls('PUT', '/projects/abc-123/pulling')[0].body).toEqual({ enabled: false });
  });

  it('Pull now sends POST /projects/abc-123/pull', async () => {
    mount();
    const section = await screen.findByRole('region', { name: 'Updates from its upstream' });

    await userEvent.click(await within(section).findByRole('button', { name: 'Pull now' }));

    await waitFor(() => expect(fakeBackend.calls('POST', '/projects/abc-123/pull')).toHaveLength(1));
    expect(fakeBackend.calls('POST', '/projects/abc-123/check')).toHaveLength(0);
  });
});
