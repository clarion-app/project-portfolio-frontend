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
   * is enabled (the Project screen reads `meta.adding_enabled` from it too).
   */
  private applyDefaults(): void {
    this.on('GET', '/projects', {
      status: 200,
      data: { data: [], meta: { node_id: '11111111-1111-4111-8111-111111111111', adding_enabled: true } },
    });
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
