import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';

/**
 * <Portfolio /> through its manifest route (/clarion-app/project-portfolio):
 * the host renders a route element with no props, so the component must take
 * none and must still render its screen.
 */

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';

const exportsOfIndex: Record<string, unknown> = await import('./index');

const PATH = '/clarion-app/project-portfolio';

describe('Portfolio via its declared route', () => {
  beforeEach(() => fakeBackend.reset());

  it('is exported from index.ts as a component taking no props', () => {
    const component = exportsOfIndex['Portfolio'];
    expect(typeof component, 'Portfolio is not exported from index.ts').toBe('function');
    expect((component as (...args: unknown[]) => unknown).length).toBe(0);
  });

  it('renders the screen heading when mounted with no props', () => {
    const Portfolio = exportsOfIndex['Portfolio'] as React.ComponentType;
    renderAtRoute(<Portfolio />, PATH);

    expect(screen.getByRole('heading', { name: /^portfolio$/i })).toBeInTheDocument();
  });
});
