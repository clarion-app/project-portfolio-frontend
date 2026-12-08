/**
 * Test support (excluded from the build): Project objects shaped exactly as
 * the API returns them (contracts/api.md), one factory per state the screens
 * distinguish.
 */
import type { ProjectType } from '../types';

export const THIS_NODE = '11111111-1111-4111-8111-111111111111';
export const OTHER_NODE = '22222222-2222-4222-8222-222222222222';

let counter = 0;

export function project(overrides: Partial<ProjectType> = {}): ProjectType {
  counter += 1;
  const id = overrides.id ?? `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
  return {
    id,
    name: `project-${counter}`,
    directory_name: `project-${counter}`,
    kind: 'git',
    languages: ['PHP'],
    manifest: { kind: 'composer', name: 'acme/project', description: 'A project' },
    activity_state: 'active',
    at_risk: false,
    paused: false,
    missing: false,
    first_seen_at: '2026-12-01T10:00:00Z',
    last_change_at: '2026-12-07T09:00:00Z',
    git: {
      branch: 'main',
      detached: false,
      has_upstream: true,
      ahead: 1,
      behind: 2,
      uncommitted: 3,
      uncommitted_since: '2026-12-07T09:00:00Z',
      last_commit_at: '2026-12-06T08:00:00Z',
      last_commit_subject: 'Fix parser',
      commits_7d: 4,
      commits_30d: 19,
    },
    plain: null,
    file_count: 812,
    file_count_capped: false,
    node_id: THIS_NODE,
    node_name: 'workstation',
    held_here: true,
    needs_re_add: false,
    location: {
      path: `/home/dev/code/project-${counter}`,
      last_checked_at: '2026-12-08T10:15:02Z',
      next_check_at: '2026-12-08T10:30:02Z',
      check_requested_at: null,
      checking: false,
      error: null,
    },
    ...overrides,
  };
}

/** Held by another node: no location, node named or not. */
export function elsewhere(overrides: Partial<ProjectType> = {}): ProjectType {
  return project({ node_id: OTHER_NODE, node_name: 'laptop', held_here: false, location: null, ...overrides });
}

export function failed(code: string, message: string, overrides: Partial<ProjectType> = {}): ProjectType {
  const base = project(overrides);
  return { ...base, location: { ...base.location!, error: { code, message } } };
}

export function listOf(data: ProjectType[], addingEnabled = true) {
  return { status: 200, data: { data, meta: { node_id: THIS_NODE, adding_enabled: addingEnabled } } };
}
