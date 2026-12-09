import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

/**
 * The change notes through the manifest's Project route, as the host mounts
 * it: the element named in package.json, taken from index.ts's exports and
 * rendered with no props. Proves the screen itself asks for the notes, not
 * only a component a test hands a project to.
 */

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { changeNote, withLatestNote } from './testing/fixtures';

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

describe('Change notes via the manifest Project route', () => {
  beforeEach(() => fakeBackend.reset());

  it('asks for the change notes of the project in the URL and shows them, mounted with no props', async () => {
    const { path: routePath, Component } = projectRoute();
    const note = changeNote({ text: 'Routed note: the parser learned tabs.' });
    const p = withLatestNote(note, { id: 'abc-123', name: 'routed-project' });
    fakeBackend.on('GET', '/projects/abc-123', { status: 200, data: p });
    fakeBackend.changeNotes('abc-123', [note]);

    renderAtRoute(<Component />, routePath, routePath.replace(':id', 'abc-123'));

    await screen.findByRole('heading', { name: 'routed-project' });
    await waitFor(() => expect(fakeBackend.calls('GET', '/projects/abc-123/change-notes').length).toBeGreaterThan(0));
    const region = await screen.findByRole('region', { name: /^change notes$/i });
    expect(await within(region).findByText('Routed note: the parser learned tabs.')).toBeInTheDocument();
  });
});
