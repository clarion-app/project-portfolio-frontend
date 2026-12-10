import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';

/**
 * <PortfolioProject /> through its manifest route
 * (/clarion-app/project-portfolio/projects/:id): the host renders a route
 * element with no props, so the component must take none and must read the
 * project id from the route with useParams.
 */

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import { project } from './testing/fixtures';

const exportsOfIndex: Record<string, unknown> = await import('./index');

const ROUTE = '/clarion-app/project-portfolio/projects/:id';
const ENTRY = '/clarion-app/project-portfolio/projects/abc-123';

describe('Project via its declared route', () => {
  beforeEach(() => fakeBackend.reset());

  it('is exported from index.ts as a component taking no props', () => {
    const component = exportsOfIndex['PortfolioProject'];
    expect(typeof component, 'Project is not exported from index.ts').toBe('function');
    expect((component as (...args: unknown[]) => unknown).length).toBe(0);
  });

  it('reads the project id from the route and renders that project when mounted with no props', async () => {
    fakeBackend.on('GET', '/projects/abc-123', { status: 200, data: project({ id: 'abc-123', name: 'routed-project' }) });
    const PortfolioProject = exportsOfIndex['PortfolioProject'] as React.ComponentType;
    renderAtRoute(<PortfolioProject />, ROUTE, ENTRY);

    expect(await screen.findByRole('heading', { name: 'routed-project' })).toBeInTheDocument();
    expect(fakeBackend.calls('GET', '/projects/abc-123').length).toBeGreaterThan(0);
  });
});
