/**
 * Test support (excluded from the build by tsconfig): a scripted stand-in for
 * the package's HTTP backend, installed by mocking `@clarion-app/frontend-base`
 * with `frontendBaseMock()`.
 *
 * The package's real RTK Query slice and real components run unchanged; only
 * the transport under `createBaseQuery` is replaced. Each test scripts
 * replies by "METHOD /path" and reads back the requests the slice made.
 *
 *   vi.mock('@clarion-app/frontend-base', async () =>
 *     (await import('./testing/fakeBackend')).frontendBaseMock());
 *
 * This module must not import the slice (it is loaded by the mock factory
 * the slice itself depends on).
 */
import type {
  AnalysisSettingsType,
  ChangeNoteType,
  LocationStatus,
  ModelTestState,
  ModelTestType,
  NodeSettingsType,
  ProjectType,
  RefusalBody,
  ScalarSettingName,
} from '../types';

export interface FakeRequest {
  method: string;
  /** Path relative to the package's route prefix, e.g. "/projects". */
  path: string;
  /** Query parameters, from the URL's query string and from `params`. */
  params: Record<string, string>;
  body: unknown;
}

export interface FakeReply {
  status: number;
  data?: unknown;
}

type Handler = FakeReply | ((request: FakeRequest) => FakeReply);

type HandleResult = { data: unknown } | { error: { status: number; data: unknown } };

/** `ChangeNotes::PAGE`. */
export const CHANGE_NOTES_PAGE = 20;

/** `ChangeNotes::INVALID_CURSOR` / `INVALID_CURSOR_MESSAGE`. */
export const INVALID_CURSOR = {
  reason: 'invalid_cursor',
  message: 'That page of change notes could not be found. Reload the project.',
} as const;

const CHANGE_NOTES_PATH = /^\/projects\/([^/]+)\/change-notes$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "Y-m-d H:i:s" in UTC, the way the database stores `written_at`. */
function storedTime(iso: string | null): string {
  return new Date(iso ?? 0).toISOString().slice(0, 19).replace('T', ' ');
}

export interface UserChannelHandler {
  event: string;
  handler: (payload: unknown, dispatch: (action: unknown) => unknown) => void;
}

class FakeBackend {
  requests: FakeRequest[] = [];
  private routes = new Map<string, Handler>();
  private patternRoutes: Array<{ method: string; pattern: RegExp; handler: Handler }> = [];
  private notesByProject = new Map<string, ChangeNoteType[]>();
  private heldNotes = new Map<string, Array<() => void>>();
  private heldReplies = new Map<string, Array<() => void>>();

  constructor() {
    this.applyDefaults();
  }

  reset(): void {
    this.requests = [];
    this.routes.clear();
    this.patternRoutes = [];
    this.notesByProject.clear();
    this.heldNotes.clear();
    this.heldReplies.clear();
    this.applyDefaults();
  }

  /**
   * What an unscripted screen gets: an empty portfolio on a node where adding
   * is enabled and an analysis model is set (the Project screen reads
   * `meta.adding_enabled` from it too), and no Test yet (the JSON `null`).
   */
  private applyDefaults(): void {
    this.on('GET', '/projects', {
      status: 200,
      data: { data: [], meta: { node_id: '11111111-1111-4111-8111-111111111111', adding_enabled: true, analysis_model: 'set' } },
    });
    this.on('GET', '/settings/analysis-model/test', { status: 200, data: null });
  }

  /**
   * Script the five analysis model endpoints as one node's state, answering
   * the way `AnalysisSettingsController` does:
   * - GET, PUT and DELETE `settings/analysis-model` answer the settings body;
   *   PUT and POST test refuse with `422 { reason, message }` in the API's
   *   order (assistant unavailable, invalid, unknown server, model too long,
   *   model not listed);
   * - POST test answers `202` with a queued test, or `409 test_in_progress`
   *   while the latest test is queued or running;
   * - GET test answers the latest test (or `null`); after a POST, each GET
   *   moves one step along `progression` (the last step then stays).
   */
  analysisSettings(
    initial: AnalysisSettingsType,
    options: { latestTest?: ModelTestType | null; progression?: ModelTestState[]; failure?: string } = {},
  ): { state: () => AnalysisSettingsType; latestTest: () => ModelTestType | null } {
    let settings: AnalysisSettingsType = structuredClone(initial);
    let latest: ModelTestType | null = options.latestTest ?? null;
    let steps: ModelTestState[] = [];
    const progression = options.progression ?? ['running', 'succeeded'];
    const failure = options.failure ?? 'The model server did not answer in time.';

    const refuse = (reason: string, message: string): FakeReply => ({ status: 422, data: { reason, message } });
    const refusal = (body: unknown): FakeReply | null => {
      const { server_id: serverId, model } = (body ?? {}) as { server_id?: unknown; model?: unknown };
      if (!settings.available) {
        return refuse('assistant_unavailable', 'The assistant is not installed on this node, so no analysis model can be chosen here.');
      }
      if (typeof serverId !== 'string' || serverId.trim() === '' || typeof model !== 'string' || model.trim() === '') {
        return refuse('invalid', 'Choose a model server and a model.');
      }
      const server = settings.servers.find((s) => s.id === serverId);
      if (!server) return refuse('unknown_server', 'That model server is not known to the assistant on this node.');
      if (model.trim().length > 255) return refuse('model_too_long', 'The model name must be at most 255 characters.');
      if (!server.models.includes(model.trim())) {
        return refuse(
          'model_not_listed',
          "That model is not listed on the chosen server. Refresh the server's model list in the assistant's settings.",
        );
      }
      return null;
    };
    const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const messageFor = (state: ModelTestState): string =>
      state === 'queued' || state === 'running'
        ? 'Testing…'
        : state === 'succeeded'
          ? 'The model answered. This choice works.'
          : state === 'abandoned'
            ? 'The test did not finish. Try again.'
            : failure;

    this.on('GET', '/settings/analysis-model', () => ({ status: 200, data: structuredClone(settings) }));
    this.on('PUT', '/settings/analysis-model', (request) => {
      const refused = refusal(request.body);
      if (refused) return refused;
      const { server_id: serverId, model } = request.body as { server_id: string; model: string };
      const server = settings.servers.find((s) => s.id === serverId)!;
      settings = {
        ...settings,
        setting: {
          server_id: serverId,
          server_name: server.name,
          model: model.trim(),
          changed_at: now(),
          server_exists: true,
          model_listed: true,
        },
      };
      return { status: 200, data: structuredClone(settings) };
    });
    this.on('DELETE', '/settings/analysis-model', () => {
      settings = { ...settings, setting: null };
      return { status: 200, data: structuredClone(settings) };
    });
    this.on('POST', '/settings/analysis-model/test', (request) => {
      const refused = refusal(request.body);
      if (refused) return refused;
      if (latest && (latest.state === 'queued' || latest.state === 'running')) {
        return { status: 409, data: { reason: 'test_in_progress', message: 'A test you started is still running. Wait for its result.' } };
      }
      const { server_id: serverId, model } = request.body as { server_id: string; model: string };
      latest = {
        id: '77777777-7777-4777-8777-777777777777',
        server_id: serverId,
        server_name: settings.servers.find((s) => s.id === serverId)?.name ?? null,
        model: model.trim(),
        state: 'queued',
        message: messageFor('queued'),
        queued_at: now(),
        started_at: null,
        finished_at: null,
      };
      steps = [...progression];
      return { status: 202, data: structuredClone(latest) };
    });
    this.on('GET', '/settings/analysis-model/test', () => {
      if (latest && steps.length > 0) {
        const state = steps.length > 1 ? steps.shift()! : steps[0];
        const finished = state !== 'queued' && state !== 'running';
        latest = {
          ...latest,
          state,
          message: messageFor(state),
          started_at: state === 'queued' ? null : (latest.started_at ?? now()),
          finished_at: finished ? (latest.finished_at ?? now()) : null,
        };
      }
      return { status: 200, data: latest === null ? null : structuredClone(latest) };
    });

    return { state: () => settings, latestTest: () => latest };
  }

  /**
   * Script `GET settings/node`, `POST settings/node/allowed-locations`,
   * `PUT settings/node/{setting}` and `DELETE settings/node/{setting}` as
   * one node's state, answering the way `NodeSettingsController` does:
   * - GET answers the settings body;
   * - POST refuses with `422 { reason, message }` in the API's order
   *   (`node_not_configured`, `location_invalid`, `location_listed`,
   *   `too_many_locations`, `confirm_whole_disk` for `/` or a path
   *   `resolvesToRoot(path)` unless the body carries
   *   `confirm_whole_disk: true`), else appends the normalised path
   *   (surrounding U+0020 spaces trimmed, runs of `/` collapsed, a trailing
   *   `/` dropped), makes the list's source `settings`, stamps `changed_at`
   *   and answers the new body. A path's status is `statusOf(path)` (by
   *   default `directory`);
   * - GET `allowed-locations/{key}/removal` refuses `node_not_configured`,
   *   then `location_not_listed` for a key not in the list, else answers
   *   `{ key, affected_projects }` with `affected(path)` (by default 0),
   *   asked at the time of each request;
   * - DELETE `allowed-locations/{key}` refuses the same way, else removes
   *   the entry, makes the list's source `settings` and answers the body;
   * - PUT (the five scalars) refuses `node_not_configured`, then the
   *   setting's own sentence for anything but a JSON boolean (pulling) or a
   *   JSON integer / ASCII-digit string within the bounds (numbers); else
   *   saves it with source `settings`;
   * - DELETE (the five scalars and `allowed_locations`) refuses
   *   `node_not_configured`, else puts back the configured value
   *   (`configured`, by default the initial value where its source is
   *   `configuration`, else the built-in default) with source
   *   `configuration`.
   * Every request is recorded (read them back with `calls()`).
   */
  nodeSettings(
    initial: NodeSettingsType,
    options: {
      statusOf?: (path: string) => LocationStatus;
      resolvesToRoot?: (path: string) => boolean;
      affected?: (path: string) => number;
      configured?: Partial<Record<ScalarSettingName, boolean | number>>;
      configuredLocations?: NodeSettingsType['allowed_locations']['locations'];
    } = {},
  ): { state: () => NodeSettingsType } {
    let settings: NodeSettingsType = structuredClone(initial);
    const statusOf = options.statusOf ?? (() => 'directory' as LocationStatus);
    const refuse = (reason: string, message: string): FakeReply => ({ status: 422, data: { reason, message } });
    const normalise = (input: unknown): string | null => {
      if (typeof input !== 'string') return null;
      let path = input.replace(/^ +| +$/g, '').replace(/\/{2,}/g, '/');
      if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
      if (!path.startsWith('/')) return null;
      if (/[\u0000-\u001f\u007f-\u009f]/.test(path)) return null;
      if (path.split('/').some((segment) => segment === '.' || segment === '..')) return null;
      if (new TextEncoder().encode(path).length > 4096) return null;
      return path;
    };
    // Any 64 hex characters do as the key: the screen treats it as opaque.
    const keyOf = (path: string): string =>
      Array.from(new TextEncoder().encode(path.padEnd(32, '#')))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 64);

    this.on('GET', '/settings/node', () => ({ status: 200, data: structuredClone(settings) }));
    this.on('POST', '/settings/node/allowed-locations', (request) => {
      if (!settings.node_configured) {
        return refuse(
          'node_not_configured',
          "This node has no node id yet, so its portfolio settings cannot be changed here. The node owner must finish the node's setup.",
        );
      }
      const path = normalise((request.body as { path?: unknown } | undefined)?.path);
      if (path === null) {
        return refuse(
          'location_invalid',
          'Enter the full path of a directory, starting with a slash, with no single-dot or double-dot parts and no control characters, at most 4,096 bytes.',
        );
      }
      if (settings.allowed_locations.locations.some((l) => l.path === path)) {
        return refuse('location_listed', 'That location is already in the list.');
      }
      if (settings.allowed_locations.locations.length >= settings.allowed_locations.max) {
        return refuse('too_many_locations', 'At most 100 allowed locations can be saved on this node.');
      }
      const wholeDisk = path === '/' || (options.resolvesToRoot?.(path) ?? false);
      if (wholeDisk && (request.body as { confirm_whole_disk?: unknown }).confirm_whole_disk !== true) {
        return refuse('confirm_whole_disk', 'This location is the root directory, so it allows the whole disk. Confirm to save it.');
      }
      settings = {
        ...settings,
        changed_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
        allowed_locations: {
          ...settings.allowed_locations,
          source: 'settings',
          locations: [...settings.allowed_locations.locations, { key: keyOf(path), path, status: statusOf(path), whole_disk: wholeDisk }],
        },
      };
      return { status: 200, data: structuredClone(settings) };
    });

    const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const builtIn: Record<ScalarSettingName, boolean | number> = {
      pull_enabled: true,
      pull_interval_minutes: 60,
      scan_interval_minutes: 15,
      requests_per_run: 20,
      requests_per_day: 200,
    };
    const scalars = Object.keys(builtIn) as ScalarSettingName[];
    const configured = (name: ScalarSettingName): boolean | number =>
      options.configured?.[name] ?? (initial[name].source === 'configuration' ? initial[name].value : builtIn[name]);
    const configuredLocations =
      options.configuredLocations ??
      (initial.allowed_locations.source === 'configuration' ? initial.allowed_locations.locations : []);
    const notConfigured = (): FakeReply =>
      refuse(
        'node_not_configured',
        "This node has no node id yet, so its portfolio settings cannot be changed here. The node owner must finish the node's setup.",
      );
    const scalarRefusals: Record<ScalarSettingName, string> = {
      pull_enabled: 'Choose whether pulling is on or off.',
      pull_interval_minutes: 'The pull interval must be a whole number of minutes from 60 to 525,600.',
      scan_interval_minutes: 'The scan interval must be a whole number of minutes from 1 to 525,600.',
      requests_per_run: 'Model requests per run must be a whole number from 0 to 1,000,000.',
      requests_per_day: 'Model requests per day must be a whole number from 0 to 1,000,000.',
    };
    const reasons: Record<ScalarSettingName, string> = {
      pull_enabled: 'pull_enabled_invalid',
      pull_interval_minutes: 'pull_interval_invalid',
      scan_interval_minutes: 'scan_interval_invalid',
      requests_per_run: 'requests_per_run_invalid',
      requests_per_day: 'requests_per_day_invalid',
    };

    for (const name of scalars) {
      this.on('PUT', `/settings/node/${name}`, (request) => {
        if (!settings.node_configured) return notConfigured();
        const value = (request.body as { value?: unknown } | undefined)?.value;
        const refused = refuse(reasons[name], scalarRefusals[name]);
        if (name === 'pull_enabled') {
          if (typeof value !== 'boolean') return refused;
          settings = { ...settings, changed_at: stamp(), pull_enabled: { value, source: 'settings' } };
          return { status: 200, data: structuredClone(settings) };
        }
        const current = settings[name];
        let number: number | null = null;
        if (typeof value === 'number' && Number.isInteger(value)) number = value;
        else if (typeof value === 'string' && /^[0-9]+$/.test(value)) number = Number(value);
        if (number === null || number < current.min || number > current.max) return refused;
        settings = { ...settings, changed_at: stamp(), [name]: { ...current, value: number, source: 'settings' } };
        return { status: 200, data: structuredClone(settings) };
      });
      this.on('DELETE', `/settings/node/${name}`, () => {
        if (!settings.node_configured) return notConfigured();
        settings = {
          ...settings,
          changed_at: stamp(),
          [name]: { ...settings[name], value: configured(name), source: 'configuration' },
        };
        return { status: 200, data: structuredClone(settings) };
      });
    }
    this.on('DELETE', '/settings/node/allowed_locations', () => {
      if (!settings.node_configured) return notConfigured();
      settings = {
        ...settings,
        changed_at: stamp(),
        allowed_locations: { ...settings.allowed_locations, source: 'configuration', locations: structuredClone(configuredLocations) },
      };
      return { status: 200, data: structuredClone(settings) };
    });

    const notListed = (): FakeReply => refuse('location_not_listed', 'That location is no longer in the list.');
    const listed = (key: string) => settings.allowed_locations.locations.find((l) => l.key === key);
    this.onPattern('GET', /^\/settings\/node\/allowed-locations\/[^/]+\/removal$/, (request) => {
      if (!settings.node_configured) return notConfigured();
      const key = request.path.split('/')[4];
      const location = listed(key);
      if (!location) return notListed();
      return { status: 200, data: { key, affected_projects: options.affected?.(location.path) ?? 0 } };
    });
    this.onPattern('DELETE', /^\/settings\/node\/allowed-locations\/[^/]+$/, (request) => {
      if (!settings.node_configured) return notConfigured();
      const key = request.path.split('/')[4];
      if (!listed(key)) return notListed();
      settings = {
        ...settings,
        changed_at: stamp(),
        allowed_locations: {
          ...settings.allowed_locations,
          source: 'settings',
          locations: settings.allowed_locations.locations.filter((l) => l.key !== key),
        },
      };
      return { status: 200, data: structuredClone(settings) };
    });

    return { state: () => settings };
  }

  /**
   * Set a project's change notes (replaces any earlier list). Every project
   * has none until this is called. `GET projects/{id}/change-notes` answers
   * the way `ProjectController::changeNotes()` does: newest first by
   * `(written_at, id)`, 20 a page, `meta.next_cursor` base64 of
   * "Y-m-d H:i:s|id" of the page's last note (null on the last page), the
   * notes strictly older than `before`; a `before` that does not decode to a
   * time and a uuid answers `422 invalid_cursor`. A reply scripted with `on()`
   * for the same path wins.
   */
  changeNotes(projectId: string, notes: ChangeNoteType[]): this {
    this.notesByProject.set(projectId, structuredClone(notes));
    return this;
  }

  /**
   * Hold every change-notes reply for `projectId` until the returned function
   * is called (to see the screen while the notes are loading).
   */
  holdChangeNotes(projectId: string): () => void {
    this.heldNotes.set(projectId, []);
    return () => {
      const waiting = this.heldNotes.get(projectId) ?? [];
      this.heldNotes.delete(projectId);
      waiting.forEach((release) => release());
    };
  }

  private changeNotesReply(projectId: string, request: FakeRequest): FakeReply {
    const sorted = [...(this.notesByProject.get(projectId) ?? [])].sort((a, b) => {
      const at = storedTime(b.written_at).localeCompare(storedTime(a.written_at));
      return at !== 0 ? at : b.id.localeCompare(a.id);
    });
    let older = sorted;
    // An empty `before` reaches the controller as no cursor.
    if (request.params.before !== undefined && request.params.before !== '') {
      let decoded: string | null = null;
      try {
        decoded = atob(request.params.before);
      } catch {
        decoded = null;
      }
      const [at, id, ...rest] = (decoded ?? '').split('|');
      if (decoded === null || rest.length > 0 || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(at ?? '') || !UUID.test(id ?? '')) {
        return { status: 422, data: { ...INVALID_CURSOR } };
      }
      older = sorted.filter((n) => {
        const t = storedTime(n.written_at);
        return t < at || (t === at && n.id < id);
      });
    }
    const page = older.slice(0, CHANGE_NOTES_PAGE);
    const last = page[page.length - 1];
    const nextCursor = older.length > CHANGE_NOTES_PAGE ? btoa(`${storedTime(last.written_at)}|${last.id}`) : null;
    return { status: 200, data: { data: structuredClone(page), meta: { next_cursor: nextCursor } } };
  }

  /**
   * Script a git project held here and its two pull actions, answering the
   * way `ProjectController::pulling()` / `pull()` do:
   * - `GET projects/{id}` answers the project as the actions left it;
   * - `PUT projects/{id}/pulling` refuses with `409 { reason, message }` when
   *   `refusals.pulling` is given, with `422` when `enabled` is not a
   *   boolean, else saves the switch and answers `200` with the project
   *   (switched off: state `off`, no Pull now, no next attempt; switched
   *   back on: the state it had before);
   * - `POST projects/{id}/pull` refuses with `409` when `refusals.pull` is
   *   given, else answers `202` with the project, `queued` unless a pull is
   *   already queued or running (then unchanged).
   */
  pullActions(initial: ProjectType, refusals: { pulling?: RefusalBody; pull?: RefusalBody } = {}): { state: () => ProjectType } {
    let current: ProjectType = structuredClone(initial);
    let beforeOff: ProjectType['pull'] = null;
    const id = initial.id;

    this.on('GET', `/projects/${id}`, () => ({ status: 200, data: structuredClone(current) }));
    this.on('PUT', `/projects/${id}/pulling`, (request) => {
      if (refusals.pulling) return { status: 409, data: { ...refusals.pulling } };
      const enabled = (request.body as { enabled?: unknown } | undefined)?.enabled;
      if (typeof enabled !== 'boolean') {
        return { status: 422, data: { message: 'The enabled field must be true or false.', errors: { enabled: ['The enabled field must be true or false.'] } } };
      }
      const pull = current.pull!;
      if (!enabled && pull.enabled) {
        beforeOff = pull;
        current = {
          ...current,
          pull: { ...pull, enabled: false, state: 'off', state_message: 'Pulling is switched off for this project on this node.', next_attempt_at: null, can_pull_now: false },
        };
      } else if (enabled && !pull.enabled) {
        current = { ...current, pull: { ...(beforeOff ?? pull), enabled: true } };
      }
      return { status: 200, data: structuredClone(current) };
    });
    this.on('POST', `/projects/${id}/pull`, () => {
      if (refusals.pull) return { status: 409, data: { ...refusals.pull } };
      const pull = current.pull!;
      if (pull.state !== 'queued' && pull.state !== 'pulling') {
        current = { ...current, pull: { ...pull, state: 'queued', state_message: 'A pull is waiting to start.', can_pull_now: false } };
      }
      return { status: 202, data: structuredClone(current) };
    });

    return { state: () => current };
  }

  /**
   * Hold every reply to METHOD path until the returned function is called
   * (to see the screen while that request runs); the reply is computed when
   * released.
   */
  hold(method: string, path: string): () => void {
    const key = `${method.toUpperCase()} ${path}`;
    this.heldReplies.set(key, []);
    return () => {
      const waiting = this.heldReplies.get(key) ?? [];
      this.heldReplies.delete(key);
      waiting.forEach((release) => release());
    };
  }

  /** Script the reply to METHOD path (replaces any earlier one). */
  on(method: string, path: string, handler: Handler): this {
    this.routes.set(`${method.toUpperCase()} ${path}`, handler);
    return this;
  }

  /**
   * Script the reply to METHOD on every path matching `pattern` (for a path
   * holding an id). A reply scripted with `on()` for the exact path wins.
   */
  onPattern(method: string, pattern: RegExp, handler: Handler): this {
    this.patternRoutes.push({ method: method.toUpperCase(), pattern, handler });
    return this;
  }

  calls(method: string, path: string): FakeRequest[] {
    return this.requests.filter((r) => r.method === method.toUpperCase() && r.path === path);
  }

  handle(args: unknown): HandleResult | Promise<HandleResult> {
    const a = (typeof args === 'string' ? { url: args } : (args ?? {})) as {
      url?: string;
      method?: string;
      body?: unknown;
      params?: Record<string, unknown>;
    };
    const [rawPath, query] = String(a.url ?? '').split('?');
    const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    const params: Record<string, string> = {};
    new URLSearchParams(query ?? '').forEach((value, key) => {
      params[key] = value;
    });
    for (const [key, value] of Object.entries(a.params ?? {})) {
      if (value !== undefined && value !== null && value !== '') params[key] = String(value);
    }
    const request: FakeRequest = {
      method: (a.method ?? 'GET').toUpperCase(),
      path,
      params,
      body: a.body,
    };
    this.requests.push(request);

    const held = this.heldReplies.get(`${request.method} ${request.path}`);
    if (held) {
      return new Promise((resolve) => held.push(() => resolve(this.reply(request))));
    }
    return this.reply(request);
  }

  private reply(request: FakeRequest): HandleResult | Promise<HandleResult> {
    const handler =
      this.routes.get(`${request.method} ${request.path}`) ??
      this.patternRoutes.find((r) => r.method === request.method && r.pattern.test(request.path))?.handler;
    const notesOf = request.method === 'GET' ? CHANGE_NOTES_PATH.exec(request.path)?.[1] : undefined;
    let reply: FakeReply;
    if (handler) {
      reply = typeof handler === 'function' ? handler(request) : handler;
    } else if (notesOf !== undefined) {
      const held = this.heldNotes.get(notesOf);
      if (held) {
        return new Promise((resolve) => held.push(() => resolve(FakeBackend.result(this.changeNotesReply(notesOf, request)))));
      }
      reply = this.changeNotesReply(notesOf, request);
    } else {
      return { error: { status: 404, data: { message: `unscripted ${request.method} ${request.path}` } } };
    }
    return FakeBackend.result(reply);
  }

  private static result(reply: FakeReply): HandleResult {
    if (reply.status >= 400) {
      return { error: { status: reply.status, data: reply.data ?? null } };
    }
    return { data: reply.data ?? null };
  }
}

export const fakeBackend = new FakeBackend();

/** Handlers the code under test registered with registerUserChannelHandler. */
export const registeredChannelHandlers: UserChannelHandler[] = [];

/** The `@clarion-app/frontend-base` module as the tests see it. */
export function frontendBaseMock() {
  return {
    createBackendConfig: () => ({
      backend: { url: 'http://localhost:8000', token: 'test-token', user: { id: 'user-1', name: 'Test User', email: 'test@test.com' } },
      updateFrontend: () => {},
    }),
    createBaseQuery: () => async (args: unknown) => fakeBackend.handle(args),
    registerUserChannelHandler: (handler: UserChannelHandler) => {
      registeredChannelHandlers.push(handler);
    },
    useUserChannel: () => {},
  };
}

/** The `./config` module as the tests see it. */
export function configMock() {
  return {
    backend: { url: 'http://localhost:8000', token: 'test-token', user: { id: 'user-1', name: 'Test User', email: 'test@test.com' } },
    updateFrontend: () => {},
  };
}
