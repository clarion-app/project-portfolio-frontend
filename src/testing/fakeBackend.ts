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
import type { AnalysisSettingsType, ModelTestState, ModelTestType } from '../types';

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

export interface UserChannelHandler {
  event: string;
  handler: (payload: unknown, dispatch: (action: unknown) => unknown) => void;
}

class FakeBackend {
  requests: FakeRequest[] = [];
  private routes = new Map<string, Handler>();

  constructor() {
    this.applyDefaults();
  }

  reset(): void {
    this.requests = [];
    this.routes.clear();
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

  /** Script the reply to METHOD path (replaces any earlier one). */
  on(method: string, path: string, handler: Handler): this {
    this.routes.set(`${method.toUpperCase()} ${path}`, handler);
    return this;
  }

  calls(method: string, path: string): FakeRequest[] {
    return this.requests.filter((r) => r.method === method.toUpperCase() && r.path === path);
  }

  handle(args: unknown): { data: unknown } | { error: { status: number; data: unknown } } {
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

    const handler = this.routes.get(`${request.method} ${request.path}`);
    if (!handler) {
      return { error: { status: 404, data: { message: `unscripted ${request.method} ${request.path}` } } };
    }
    const reply = typeof handler === 'function' ? handler(request) : handler;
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
