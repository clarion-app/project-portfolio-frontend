import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./config', async () => (await import('./testing/fakeBackend')).configMock());
vi.mock('@clarion-app/frontend-base', async () => (await import('./testing/fakeBackend')).frontendBaseMock());

import { fakeBackend } from './testing/fakeBackend';
import { renderAtRoute } from './testing/renderWithStore';
import {
  HOSTED_SERVER,
  LOCAL_SERVER,
  NODE_SETTING_REFUSALS,
  NO_SERVERS_SENTENCE,
  REFUSALS,
  TEST_MESSAGES,
  UNAVAILABLE_SENTENCE,
  allowedLocation,
  modelTest,
  nodeSettings,
  nodeSettingsNoNode,
  settingsModelNotListed,
  settingsNoServers,
  settingsServerGone,
  settingsSet,
  settingsUnavailable,
  settingsUnset,
} from './testing/fixtures';
import { PortfolioSettings } from './PortfolioSettings';
import type { AnalysisSettingsType, ModelTestState, ModelTestType, NodeSettingsType } from './types';

const ROUTE = '/clarion-app/project-portfolio/settings';
const SETTINGS = '/settings/analysis-model';
const TEST = '/settings/analysis-model/test';

const NOTHING_CHOSEN = 'No analysis model is chosen on this node.';
const SERVER_GONE = 'The chosen model server no longer exists on this node. Choose another.';
const MODEL_NOT_LISTED = 'The chosen model is no longer listed on its server.';
const HELP_LINE =
  'Project material (README, manifests, top-level names, commit subjects, diff statistics and changed file names) is sent only to the server and model chosen here. If that server redirects a request elsewhere, the request may follow it, so choose a server you trust.';

function show(
  initial: AnalysisSettingsType,
  options: { latestTest?: ModelTestType | null; progression?: ModelTestState[]; failure?: string } = {},
) {
  const backend = fakeBackend.analysisSettings(initial, options);
  const rendered = renderAtRoute(<PortfolioSettings />, ROUTE);
  return { ...rendered, backend };
}

const serverSelect = () => screen.findByRole('combobox', { name: /model server/i });
const modelSelect = () => screen.findByRole('combobox', { name: /^model$/i });

/** The real choices of a select (a placeholder option has an empty value). */
function choices(select: HTMLElement): string[] {
  return within(select)
    .getAllByRole('option')
    .filter((o) => (o as HTMLOptionElement).value !== '')
    .map((o) => o.textContent ?? '');
}

describe('Portfolio settings: what the node has', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows the no-servers setup sentence and no server or model control', async () => {
    show(settingsNoServers());
    expect(await screen.findByText(NO_SERVERS_SENTENCE)).toBeInTheDocument();
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /save|clear|test/i })).toBeNull();
  });

  it('shows the assistant-unavailable setup sentence and no server or model control', async () => {
    show(settingsUnavailable());
    expect(await screen.findByText(UNAVAILABLE_SENTENCE)).toBeInTheDocument();
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /save|clear|test/i })).toBeNull();
  });

  it('shows the current setting with its server, model and when it changed', async () => {
    show(settingsSet());
    expect(await screen.findByText('Analysis model: Hosted · gpt-4.1-mini, changed 2 hours ago')).toBeInTheDocument();
  });

  it('says when nothing is chosen', async () => {
    show(settingsUnset());
    expect(await screen.findByText(NOTHING_CHOSEN)).toBeInTheDocument();
    expect(await serverSelect()).toBeInTheDocument();
  });

  it('says when the chosen server no longer exists', async () => {
    show(settingsServerGone());
    expect(await screen.findByText(SERVER_GONE)).toBeInTheDocument();
  });

  it('says when the chosen model is no longer listed on its server', async () => {
    show(settingsModelNotListed());
    expect(await screen.findByText(MODEL_NOT_LISTED)).toBeInTheDocument();
    expect(screen.queryByText(SERVER_GONE)).toBeNull();
  });

  it('shows the limits read only, the help line, and a link back to the Portfolio', async () => {
    show(settingsSet());
    expect(
      await screen.findByText(
        "At most 7 model requests per minute's run and 31 per day on this node, for descriptions and change notes together. They are changed under Node settings below.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(HELP_LINE)).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).toBeNull();
    const back = screen.getAllByRole('link').filter((a) => a.getAttribute('href') === '/clarion-app/project-portfolio');
    expect(back).toHaveLength(1);
  });
});

describe('Portfolio settings: choosing, saving and clearing', () => {
  beforeEach(() => fakeBackend.reset());

  it('lists the servers, and the models of the chosen server', async () => {
    show(settingsUnset());
    const server = await serverSelect();
    expect(choices(server)).toEqual(['Hosted', 'Local']);

    await userEvent.selectOptions(server, LOCAL_SERVER);
    expect(choices(await modelSelect())).toEqual(['llama3']);

    await userEvent.selectOptions(server, HOSTED_SERVER);
    expect(choices(await modelSelect())).toEqual(['gpt-4.1-mini', 'gpt-4.1']);
  });

  it('starts from the saved choice and shows Save only when the selection differs', async () => {
    show(settingsSet());
    await screen.findByText(/^Analysis model: Hosted/);
    expect((await serverSelect()) as HTMLSelectElement).toHaveValue(HOSTED_SERVER);
    expect((await modelSelect()) as HTMLSelectElement).toHaveValue('gpt-4.1-mini');
    expect(screen.queryByRole('button', { name: /^save$/i })).toBeNull();

    await userEvent.selectOptions(await modelSelect(), 'gpt-4.1');
    expect(screen.getByRole('button', { name: /^save$/i })).toBeInTheDocument();

    await userEvent.selectOptions(await modelSelect(), 'gpt-4.1-mini');
    expect(screen.queryByRole('button', { name: /^save$/i })).toBeNull();
  });

  it('saves the chosen server and model with a PUT, then shows the new setting', async () => {
    show(settingsUnset());
    await userEvent.selectOptions(await serverSelect(), LOCAL_SERVER);
    await userEvent.selectOptions(await modelSelect(), 'llama3');
    await userEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(fakeBackend.calls('PUT', SETTINGS)).toHaveLength(1));
    expect(fakeBackend.calls('PUT', SETTINGS)[0].body).toEqual({ server_id: LOCAL_SERVER, model: 'llama3' });
    expect(await screen.findByText(/^Analysis model: Local · llama3, changed /)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^save$/i })).toBeNull();
  });

  it('shows a refusal message verbatim', async () => {
    show(settingsSet());
    fakeBackend.on('PUT', SETTINGS, { status: 422, data: REFUSALS.model_not_listed });
    await userEvent.selectOptions(await modelSelect(), 'gpt-4.1');
    await userEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByText(REFUSALS.model_not_listed.message)).toBeInTheDocument();
  });

  it('shows Clear only with a setting, and clears it with a DELETE', async () => {
    show(settingsSet());
    await userEvent.click(await screen.findByRole('button', { name: /^clear$/i }));
    await waitFor(() => expect(fakeBackend.calls('DELETE', SETTINGS)).toHaveLength(1));
    expect(await screen.findByText(NOTHING_CHOSEN)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^clear$/i })).toBeNull();
  });

  it('shows no Clear when nothing is chosen', async () => {
    show(settingsUnset());
    await screen.findByText(NOTHING_CHOSEN);
    expect(await serverSelect()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^clear$/i })).toBeNull();
  });
});

describe('Portfolio settings: Test', () => {
  beforeEach(() => fakeBackend.reset());
  afterEach(() => vi.useRealTimers());

  it('tests the current selection without saving it', async () => {
    show(settingsSet());
    await userEvent.selectOptions(await modelSelect(), 'gpt-4.1');
    await userEvent.click(screen.getByRole('button', { name: /^test$/i }));

    await waitFor(() => expect(fakeBackend.calls('POST', TEST)).toHaveLength(1));
    expect(fakeBackend.calls('POST', TEST)[0].body).toEqual({ server_id: HOSTED_SERVER, model: 'gpt-4.1' });
    expect(fakeBackend.calls('PUT', SETTINGS)).toHaveLength(0);
    expect(screen.getByText(/^Analysis model: Hosted · gpt-4\.1-mini, changed /)).toBeInTheDocument();
  });

  it('shows "Testing…" with the button disabled, polls every 2 seconds, then shows success in a success style', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    show(settingsSet(), { progression: ['running', 'running', 'succeeded'] });

    await user.click(await screen.findByRole('button', { name: /^test$/i }));
    await waitFor(() => expect(fakeBackend.calls('POST', TEST)).toHaveLength(1));
    expect((await screen.findAllByText(TEST_MESSAGES.testing)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /test/i })).toBeDisabled();

    const before = fakeBackend.calls('GET', TEST).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_100);
    });
    await waitFor(() => expect(fakeBackend.calls('GET', TEST).length).toBeGreaterThan(before));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_300);
    });
    const message = await screen.findByText(TEST_MESSAGES.succeeded);
    expect(message.className).toMatch(/success/);
    expect(screen.getByRole('button', { name: /^test$/i })).toBeEnabled();

    // Finished: no more polling.
    const settled = fakeBackend.calls('GET', TEST).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_300);
    });
    expect(fakeBackend.calls('GET', TEST).length).toBe(settled);
  });

  it('shows a failure message verbatim in a danger style', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const failure = 'The model server refused or failed the request (HTTP 503).';
    show(settingsSet(), { progression: ['running', 'failed'], failure });

    await user.click(await screen.findByRole('button', { name: /^test$/i }));
    await waitFor(() => expect(fakeBackend.calls('POST', TEST)).toHaveLength(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_300);
    });
    const message = await screen.findByText(failure);
    expect(message.className).toMatch(/danger/);
  });

  it('shows an abandoned test from earlier verbatim in a danger style', async () => {
    show(settingsSet(), { latestTest: modelTest('abandoned') });
    const message = await screen.findByText(TEST_MESSAGES.abandoned);
    expect(message.className).toMatch(/danger/);
    expect(screen.getByRole('button', { name: /^test$/i })).toBeEnabled();
  });

  it('shows an earlier test that is still running as "Testing…" with the button disabled', async () => {
    show(settingsSet(), { latestTest: modelTest('running') });
    expect((await screen.findAllByText(TEST_MESSAGES.testing)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /test/i })).toBeDisabled();
  });

  it('shows the test_in_progress message', async () => {
    show(settingsSet());
    fakeBackend.on('POST', TEST, { status: 409, data: REFUSALS.test_in_progress });
    await userEvent.click(await screen.findByRole('button', { name: /^test$/i }));
    expect(await screen.findByText(REFUSALS.test_in_progress.message)).toBeInTheDocument();
  });

  it('shows a Test refusal message verbatim', async () => {
    show(settingsSet());
    fakeBackend.on('POST', TEST, { status: 422, data: REFUSALS.unknown_server });
    await userEvent.click(await screen.findByRole('button', { name: /^test$/i }));
    expect(await screen.findByText(REFUSALS.unknown_server.message)).toBeInTheDocument();
  });
});

/* ---- Node settings: allowed locations ---- */

const NODE = '/settings/node';
const LOCATIONS = '/settings/node/allowed-locations';
const NO_LOCATIONS = 'No locations are allowed on this node.';
const SOURCE_SETTINGS = 'Set on this screen';
const SOURCE_CONFIGURATION = "From the node's configuration";
const STATUS_LABELS = {
  directory: 'Found',
  not_found: 'Not found on this node',
  not_directory: 'Not a directory on this node',
} as const;

function showNode(initial: NodeSettingsType, analysis: AnalysisSettingsType | null = settingsSet()) {
  if (analysis) fakeBackend.analysisSettings(analysis);
  const backend = fakeBackend.nodeSettings(initial);
  const rendered = renderAtRoute(<PortfolioSettings />, ROUTE);
  return { ...rendered, backend };
}

/** The Node settings section, once its heading is shown. */
async function nodeSection(): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { level: 2, name: /^node settings$/i });
  const section = heading.closest('section') ?? heading.parentElement;
  expect(section, 'the Node settings heading sits in its own section').not.toBeNull();
  return section as HTMLElement;
}

/** The source labels shown under the "Allowed locations" subheading, before the next subheading. */
async function locationSourceLabels(section: HTMLElement): Promise<string[]> {
  const start = await within(section).findByRole('heading', { level: 3, name: /^allowed locations$/i });
  const next = within(section)
    .queryAllByRole('heading', { level: 3 })
    .find((h) => start.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING);
  return [SOURCE_SETTINGS, SOURCE_CONFIGURATION]
    .flatMap((text) => within(section).queryAllByText(text))
    .filter((el) => start.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
    .filter((el) => !next || el.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING)
    .map((el) => el.textContent ?? '');
}

const addField = () => screen.findByRole('textbox', { name: /^add a location$/i });
const addButton = () => screen.getByRole('button', { name: /^add$/i });

describe('Portfolio settings: Node settings, allowed locations', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows the Node settings section with its Allowed locations subheading below the Analysis model section', async () => {
    showNode(nodeSettings());
    const node = await screen.findByRole('heading', { level: 2, name: /^node settings$/i });
    const analysis = screen.getByRole('heading', { level: 2, name: /^analysis model$/i });
    expect(analysis.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 3, name: /^allowed locations$/i })).toBeInTheDocument();
    await waitFor(() => expect(fakeBackend.calls('GET', NODE).length).toBeGreaterThan(0));
  });

  it('says when no location is allowed', async () => {
    showNode(nodeSettings());
    const section = await nodeSection();
    expect(await within(section).findByText(NO_LOCATIONS)).toBeInTheDocument();
  });

  it('lists each location with its path as plain text and its status', async () => {
    showNode(
      nodeSettings({
        allowed_locations: {
          source: 'settings',
          max: 100,
          locations: [
            allowedLocation('/home/me/projects', 'directory'),
            allowedLocation('/mnt/archive', 'not_found'),
            allowedLocation('/home/me/notes.txt', 'not_directory'),
          ],
        },
      }),
    );
    const section = await nodeSection();
    for (const [path, label] of [
      ['/home/me/projects', STATUS_LABELS.directory],
      ['/mnt/archive', STATUS_LABELS.not_found],
      ['/home/me/notes.txt', STATUS_LABELS.not_directory],
    ]) {
      const entry = (await within(section).findByText(path)).closest('li') ?? (await within(section).findByText(path)).parentElement!;
      expect(within(entry as HTMLElement).getByText(label)).toBeInTheDocument();
    }
    expect(within(section).queryByText(NO_LOCATIONS)).toBeNull();
    expect(within(section).queryByRole('link', { name: '/home/me/projects' })).toBeNull();
  });

  it('labels a list saved on this screen', async () => {
    showNode(nodeSettings({ allowed_locations: { source: 'settings', max: 100, locations: [allowedLocation('/srv/code')] } }));
    const section = await nodeSection();
    expect(await within(section).findByText(SOURCE_SETTINGS)).toBeInTheDocument();
    // The list's own label: the source labels under "Allowed locations",
    // before the next subheading (the other settings have their own).
    expect(await locationSourceLabels(section)).toEqual([SOURCE_SETTINGS]);
  });

  it("labels a list from the node's configuration", async () => {
    showNode(nodeSettings({ allowed_locations: { source: 'configuration', max: 100, locations: [allowedLocation('/srv/code')] } }));
    const section = await nodeSection();
    expect((await within(section).findAllByText(SOURCE_CONFIGURATION)).length).toBeGreaterThan(0);
  });

  it('adds a location with a POST of the typed path, then shows it in the list', async () => {
    showNode(nodeSettings());
    const field = await addField();
    await userEvent.type(field, '/srv/code');
    await userEvent.click(addButton());

    await waitFor(() => expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(1));
    expect(fakeBackend.calls('POST', LOCATIONS)[0].body).toEqual({ path: '/srv/code' });
    const section = await nodeSection();
    expect(await within(section).findByText('/srv/code')).toBeInTheDocument();
    expect(within(section).queryByText(NO_LOCATIONS)).toBeNull();
    expect(await within(section).findByText(SOURCE_SETTINGS)).toBeInTheDocument();
  });

  it('shows an add refusal under the field and adds nothing', async () => {
    showNode(nodeSettings({ allowed_locations: { source: 'settings', max: 100, locations: [allowedLocation('/srv/code')] } }));
    await userEvent.type(await addField(), '/srv/code/');
    await userEvent.click(addButton());

    expect(await screen.findByText(NODE_SETTING_REFUSALS.location_listed.message)).toBeInTheDocument();
    expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(1);
    const section = await nodeSection();
    expect(within(section).getAllByText('/srv/code')).toHaveLength(1);
  });

  it('shows a refused invalid path verbatim', async () => {
    showNode(nodeSettings());
    fakeBackend.on('POST', LOCATIONS, { status: 422, data: NODE_SETTING_REFUSALS.location_invalid });
    await userEvent.type(await addField(), 'relative/path');
    await userEvent.click(addButton());

    expect(await screen.findByText(NODE_SETTING_REFUSALS.location_invalid.message)).toBeInTheDocument();
    expect(fakeBackend.calls('POST', LOCATIONS)[0].body).toEqual({ path: 'relative/path' });
  });

  it('shows the section when the analysis settings cannot be loaded', async () => {
    fakeBackend.on('GET', SETTINGS, { status: 500, data: { message: 'Server Error' } });
    showNode(nodeSettings({ allowed_locations: { source: 'settings', max: 100, locations: [allowedLocation('/srv/code')] } }), null);

    expect(await screen.findByText('The settings could not be loaded.')).toBeInTheDocument();
    const section = await nodeSection();
    expect(await within(section).findByText('/srv/code')).toBeInTheDocument();
    expect(await addField()).toBeInTheDocument();
  });

  it('shows the section when the assistant is not installed', async () => {
    showNode(nodeSettings(), settingsUnavailable());

    expect(await screen.findByText(UNAVAILABLE_SENTENCE)).toBeInTheDocument();
    const section = await nodeSection();
    expect(await within(section).findByText(NO_LOCATIONS)).toBeInTheDocument();
    expect(await addField()).toBeInTheDocument();
  });

  it('without a node id shows the setup sentence and the values read only', async () => {
    showNode(nodeSettingsNoNode({ allowed_locations: { source: 'configuration', max: 100, locations: [allowedLocation('/srv/code')] } }));
    const section = await nodeSection();

    expect(await within(section).findByText(NODE_SETTING_REFUSALS.node_not_configured.message)).toBeInTheDocument();
    expect(within(section).getByText('/srv/code')).toBeInTheDocument();
    expect(within(section).queryByRole('textbox', { name: /add a location/i })).toBeNull();
    expect(within(section).queryByRole('button', { name: /^add$/i })).toBeNull();
  });

  it('names no configuration variable anywhere on the screen', async () => {
    showNode(nodeSettings({ allowed_locations: { source: 'configuration', max: 100, locations: [allowedLocation('/srv/code', 'not_found')] } }));
    await within(await nodeSection()).findByText('/srv/code');
    expect(document.body.textContent ?? '').not.toMatch(/PROJECT_PORTFOLIO_/);
  });
});

/* ---- Node settings: pulling, checks and model requests ---- */

const SOURCE_TEXTS = [SOURCE_SETTINGS, SOURCE_CONFIGURATION];

const NUMBER_LABELS = {
  pull_interval_minutes: 'Pull interval (minutes)',
  scan_interval_minutes: 'Scan interval (minutes)',
  requests_per_run: 'Model requests per run',
  requests_per_day: 'Model requests per day',
} as const;

type NumberName = keyof typeof NUMBER_LABELS;
const NUMBER_NAMES = Object.keys(NUMBER_LABELS) as NumberName[];
const PULL_CHECKBOX = 'Pull git projects on this node';

const numberInput = (name: NumberName) => screen.findByRole('spinbutton', { name: NUMBER_LABELS[name] });
const pullCheckbox = () => screen.findByRole('checkbox', { name: PULL_CHECKBOX });

/**
 * The control's own group: the smallest element around it that holds a
 * source label ("Set on this screen" / "From the node's configuration").
 * Each setting shows its own label next to it, so the group holds exactly one.
 */
function groupOf(control: HTMLElement): HTMLElement {
  let node: HTMLElement | null = control.parentElement;
  while (node) {
    const labels = SOURCE_TEXTS.flatMap((text) => within(node as HTMLElement).queryAllByText(text));
    if (labels.length > 0) {
      expect(labels, 'the setting shows exactly one source label next to it').toHaveLength(1);
      return node;
    }
    node = node.parentElement;
  }
  throw new Error('no source label next to the control');
}

const saveIn = (group: HTMLElement) => within(group).getByRole('button', { name: /^save$/i });
const resetIn = (group: HTMLElement) => within(group).queryByRole('button', { name: /^reset$/i });

/** A node whose four numbers and pulling differ from the built-in defaults. */
function scalarSettings(overrides: Partial<NodeSettingsType> = {}): NodeSettingsType {
  return nodeSettings({
    pull_enabled: { value: true, source: 'configuration' },
    pull_interval_minutes: { value: 90, source: 'configuration', min: 60, max: 525600 },
    scan_interval_minutes: { value: 25, source: 'configuration', min: 1, max: 525600 },
    requests_per_run: { value: 7, source: 'configuration', min: 0, max: 1000000 },
    requests_per_day: { value: 77, source: 'configuration', min: 0, max: 1000000 },
    ...overrides,
  });
}

describe('Portfolio settings: Node settings, pulling, checks and model requests', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows the Pulling and Checks and model requests subheadings inside Node settings', async () => {
    showNode(scalarSettings());
    const section = await nodeSection();
    for (const name of [/^allowed locations$/i, /^pulling$/i, /^checks and model requests$/i]) {
      expect(await within(section).findByRole('heading', { level: 3, name })).toBeInTheDocument();
    }
  });

  it('shows each value in effect with its bounds and its source', async () => {
    showNode(
      scalarSettings({
        scan_interval_minutes: { value: 25, source: 'settings', min: 1, max: 525600 },
        pull_enabled: { value: false, source: 'settings' },
      }),
    );
    const section = await nodeSection();
    const expected: Record<NumberName, [number, number, number]> = {
      pull_interval_minutes: [90, 60, 525600],
      scan_interval_minutes: [25, 1, 525600],
      requests_per_run: [7, 0, 1000000],
      requests_per_day: [77, 0, 1000000],
    };
    for (const name of NUMBER_NAMES) {
      const input = (await numberInput(name)) as HTMLInputElement;
      expect(section.contains(input), `${name} is in the Node settings section`).toBe(true);
      const [value, min, max] = expected[name];
      expect(Number(input.value)).toBe(value);
      expect(input.min).toBe(String(min));
      expect(input.max).toBe(String(max));
      const source = name === 'scan_interval_minutes' ? SOURCE_SETTINGS : SOURCE_CONFIGURATION;
      expect(within(groupOf(input)).getByText(source)).toBeInTheDocument();
    }
    const checkbox = (await pullCheckbox()) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(within(groupOf(checkbox)).getByText(SOURCE_SETTINGS)).toBeInTheDocument();
  });

  it('places pulling and the pull interval under Pulling, and the rest under Checks and model requests', async () => {
    showNode(scalarSettings());
    const section = await nodeSection();
    const pulling = await within(section).findByRole('heading', { level: 3, name: /^pulling$/i });
    const checks = within(section).getByRole('heading', { level: 3, name: /^checks and model requests$/i });
    const after = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    for (const control of [await pullCheckbox(), await numberInput('pull_interval_minutes')]) {
      expect(after(pulling, control) && after(control, checks)).toBe(true);
    }
    for (const name of ['scan_interval_minutes', 'requests_per_run', 'requests_per_day'] as const) {
      expect(after(checks, await numberInput(name))).toBe(true);
    }
  });

  it('saves pulling as soon as the checkbox changes', async () => {
    showNode(scalarSettings());
    await userEvent.click(await pullCheckbox());

    await waitFor(() => expect(fakeBackend.calls('PUT', '/settings/node/pull_enabled')).toHaveLength(1));
    expect(fakeBackend.calls('PUT', '/settings/node/pull_enabled')[0].body).toEqual({ value: false });
    await waitFor(async () => expect(((await pullCheckbox()) as HTMLInputElement).checked).toBe(false));
    expect(await within(groupOf(await pullCheckbox())).findByText(SOURCE_SETTINGS)).toBeInTheDocument();
  });

  it.each(NUMBER_NAMES)('saves %s with a PUT of the value as typed', async (name) => {
    showNode(scalarSettings());
    const input = await numberInput(name);
    await userEvent.clear(input);
    await userEvent.type(input, '120');
    await userEvent.click(saveIn(groupOf(input)));

    await waitFor(() => expect(fakeBackend.calls('PUT', `/settings/node/${name}`)).toHaveLength(1));
    expect(String((fakeBackend.calls('PUT', `/settings/node/${name}`)[0].body as { value: unknown }).value)).toBe('120');
    expect(fakeBackend.requests.filter((r) => r.method === 'PUT' && r.path !== `/settings/node/${name}`)).toHaveLength(0);
    await waitFor(async () => expect(within(groupOf(await numberInput(name))).getByText(SOURCE_SETTINGS)).toBeInTheDocument());
  });

  it('shows Reset only for a saved setting', async () => {
    showNode(
      scalarSettings({
        requests_per_run: { value: 3, source: 'settings', min: 0, max: 1000000 },
      }),
    );
    for (const name of NUMBER_NAMES) {
      const reset = resetIn(groupOf(await numberInput(name)));
      if (name === 'requests_per_run') expect(reset, `${name} is saved`).not.toBeNull();
      else expect(reset, `${name} is not saved`).toBeNull();
    }
    expect(resetIn(groupOf(await pullCheckbox()))).toBeNull();
  });

  it.each([...NUMBER_NAMES, 'pull_enabled' as const])('resets a saved %s with a DELETE', async (name) => {
    const saved =
      name === 'pull_enabled'
        ? { pull_enabled: { value: false, source: 'settings' as const } }
        : { [name]: { ...scalarSettings()[name], value: 120, source: 'settings' as const } };
    showNode(scalarSettings(saved));
    const control = name === 'pull_enabled' ? await pullCheckbox() : await numberInput(name);
    await userEvent.click(resetIn(groupOf(control))!);

    await waitFor(() => expect(fakeBackend.calls('DELETE', `/settings/node/${name}`)).toHaveLength(1));
    expect(fakeBackend.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);
    await waitFor(async () => {
      const again = name === 'pull_enabled' ? await pullCheckbox() : await numberInput(name);
      expect(within(groupOf(again)).getByText(SOURCE_CONFIGURATION)).toBeInTheDocument();
      expect(resetIn(groupOf(again))).toBeNull();
    });
  });

  it('sends a pull interval of 59 and shows the server’s sentence', async () => {
    showNode(scalarSettings());
    const input = (await numberInput('pull_interval_minutes')) as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, '59');
    const save = saveIn(groupOf(input)) as HTMLButtonElement;
    const form = input.closest('form');
    expect(form === null || form.noValidate || save.type === 'button', 'no browser validation can block the Save').toBe(true);
    await userEvent.click(save);

    await waitFor(() => expect(fakeBackend.calls('PUT', '/settings/node/pull_interval_minutes')).toHaveLength(1));
    expect(String((fakeBackend.calls('PUT', '/settings/node/pull_interval_minutes')[0].body as { value: unknown }).value)).toBe('59');
    expect(await screen.findByText(NODE_SETTING_REFUSALS.pull_interval_invalid.message)).toBeInTheDocument();
    expect(within(groupOf(input)).getByText(SOURCE_CONFIGURATION)).toBeInTheDocument();
  });

  it('shows a refused value’s sentence as it is', async () => {
    showNode(scalarSettings());
    fakeBackend.on('PUT', '/settings/node/requests_per_day', { status: 422, data: NODE_SETTING_REFUSALS.requests_per_day_invalid });
    const input = await numberInput('requests_per_day');
    await userEvent.clear(input);
    await userEvent.type(input, '5');
    await userEvent.click(saveIn(groupOf(input)));

    expect(await screen.findByText(NODE_SETTING_REFUSALS.requests_per_day_invalid.message)).toBeInTheDocument();
  });

  it('shows the new limits in the Analysis model section after a limit is saved', async () => {
    showNode(scalarSettings());
    await waitFor(() => expect(fakeBackend.calls('GET', SETTINGS).length).toBeGreaterThan(0));
    const before = fakeBackend.calls('GET', SETTINGS).length;
    const input = await numberInput('requests_per_run');
    await userEvent.clear(input);
    await userEvent.type(input, '3');
    await userEvent.click(saveIn(groupOf(input)));

    await waitFor(() => expect(fakeBackend.calls('PUT', '/settings/node/requests_per_run')).toHaveLength(1));
    await waitFor(() => expect(fakeBackend.calls('GET', SETTINGS).length).toBeGreaterThan(before));
  });

  it('without a node id shows the values with no Save or Reset', async () => {
    showNode(
      nodeSettingsNoNode({
        scan_interval_minutes: { value: 25, source: 'configuration', min: 1, max: 525600 },
      }),
    );
    const section = await nodeSection();
    expect(await within(section).findByText(NODE_SETTING_REFUSALS.node_not_configured.message)).toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: /^save$/i })).toBeNull();
    expect(within(section).queryByRole('button', { name: /^reset$/i })).toBeNull();
    for (const control of [...within(section).queryAllByRole('spinbutton'), ...within(section).queryAllByRole('checkbox')]) {
      const input = control as HTMLInputElement;
      expect(input.disabled || input.readOnly, 'shown read only').toBe(true);
    }
    const shownAsText = within(section).queryAllByText(/\b25\b/).length > 0;
    const shownInInput = within(section)
      .queryAllByRole('spinbutton')
      .some((input) => (input as HTMLInputElement).value === '25');
    expect(shownAsText || shownInInput, 'the scan interval in effect is shown').toBe(true);
  });

  it('shows the new limits line and names no configuration anywhere, with every sentence it owns within 255 characters', async () => {
    showNode(
      scalarSettings({
        allowed_locations: {
          source: 'configuration',
          max: 100,
          locations: [allowedLocation('/srv/code'), allowedLocation('/mnt/gone', 'not_found'), allowedLocation('/srv/file', 'not_directory')],
        },
        requests_per_run: { value: 3, source: 'settings', min: 0, max: 1000000 },
      }),
    );
    const section = await nodeSection();
    await within(section).findByText('/srv/code');
    await numberInput('requests_per_day');
    const limits = await screen.findByText(
      "At most 7 model requests per minute's run and 31 per day on this node, for descriptions and change notes together. They are changed under Node settings below.",
    );

    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/PROJECT_PORTFOLIO_/);
    expect(text).not.toMatch(/by its configuration/);

    const owned = [
      limits,
      ...within(section).getAllByText(SOURCE_SETTINGS),
      ...within(section).getAllByText(SOURCE_CONFIGURATION),
      ...Object.values(STATUS_LABELS).map((label) => within(section).getByText(label)),
    ];
    for (const element of owned) {
      expect((element.textContent ?? '').length, element.textContent ?? '').toBeLessThanOrEqual(255);
    }
  });

  it('keeps the empty-list line within 255 characters', async () => {
    showNode(scalarSettings());
    const line = await within(await nodeSection()).findByText((text) => text.startsWith(NO_LOCATIONS));
    expect(line.textContent).toBe(NO_LOCATIONS);
    expect((line.textContent ?? '').length).toBeLessThanOrEqual(255);
  });
});

/* ---- Node settings: the whole disk, removing a location, resetting the list ---- */

const WHOLE_DISK_PROMPT =
  'This allows the whole disk: every directory on this node can be added as a project. Allow the whole disk?';
const GENERIC_FAILURE = 'Something went wrong. Try again.';

function removalPrompt(n: number): string {
  return n === 1
    ? "1 of this node's projects lies under this location and under no other allowed location. They keep their records and will be refused at their next check. Remove it?"
    : `${n} of this node's projects lie under this location and under no other allowed location. They keep their records and will be refused at their next check. Remove it?`;
}

function showLocations(
  initial: NodeSettingsType,
  options: Parameters<typeof fakeBackend.nodeSettings>[1] = {},
) {
  fakeBackend.analysisSettings(settingsSet());
  const backend = fakeBackend.nodeSettings(initial, options);
  const rendered = renderAtRoute(<PortfolioSettings />, ROUTE);
  return { ...rendered, backend };
}

/** The confirmation holding `text`: the smallest element around it that also holds a Cancel button. */
function confirmationOf(text: HTMLElement): HTMLElement {
  let node: HTMLElement | null = text;
  while (node) {
    if (within(node).queryByRole('button', { name: /^cancel$/i })) return node;
    node = node.parentElement;
  }
  throw new Error('no Cancel button around the confirmation');
}

/** The list entry showing `path`, with its Remove button. */
async function entryOf(path: string): Promise<HTMLElement> {
  const section = await nodeSection();
  const text = await within(section).findByText(path);
  return (text.closest('li') ?? text.parentElement) as HTMLElement;
}

const removeIn = (entry: HTMLElement) => within(entry).getByRole('button', { name: /^remove$/i });

const savedList = (...paths: string[]): Partial<NodeSettingsType> => ({
  allowed_locations: { source: 'settings', max: 100, locations: paths.map((p) => allowedLocation(p)) },
});

const removalCalls = () => fakeBackend.requests.filter((r) => r.method === 'GET' && /\/removal$/.test(r.path));
const removeCalls = () =>
  fakeBackend.requests.filter((r) => r.method === 'DELETE' && r.path.startsWith(`${LOCATIONS}/`));

describe('Portfolio settings: Node settings, the whole disk', () => {
  beforeEach(() => fakeBackend.reset());

  it.each(['/', '//', '/ ', '///', ' / '])('warns before any request when %j is typed', async (typed) => {
    showLocations(nodeSettings());
    await userEvent.type(await addField(), typed);
    await userEvent.click(addButton());

    expect(await screen.findByText(WHOLE_DISK_PROMPT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^allow the whole disk$/i })).toBeInTheDocument();
    expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(0);
  });

  it('does not warn for "/ /" and sends it as typed', async () => {
    showLocations(nodeSettings());
    await userEvent.type(await addField(), '/ /');
    await userEvent.click(addButton());

    await waitFor(() => expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(1));
    expect(fakeBackend.calls('POST', LOCATIONS)[0].body).toEqual({ path: '/ /' });
    expect(screen.queryByText(WHOLE_DISK_PROMPT)).toBeNull();
  });

  it('allowing the whole disk sends the path with confirm_whole_disk', async () => {
    showLocations(nodeSettings());
    await userEvent.type(await addField(), '//');
    await userEvent.click(addButton());
    await userEvent.click(within(confirmationOf(await screen.findByText(WHOLE_DISK_PROMPT))).getByRole('button', { name: /^allow the whole disk$/i }));

    await waitFor(() => expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(1));
    expect(fakeBackend.calls('POST', LOCATIONS)[0].body).toEqual({ path: '//', confirm_whole_disk: true });
    expect(await within(await nodeSection()).findByText('/')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(WHOLE_DISK_PROMPT)).toBeNull());
  });

  it('Cancel sends nothing', async () => {
    showLocations(nodeSettings());
    await userEvent.type(await addField(), '/');
    await userEvent.click(addButton());
    await userEvent.click(within(confirmationOf(await screen.findByText(WHOLE_DISK_PROMPT))).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByText(WHOLE_DISK_PROMPT)).toBeNull());
    expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(0);
    expect(within(await nodeSection()).getByText(NO_LOCATIONS)).toBeInTheDocument();
  });

  it('shows the warning when the server answers confirm_whole_disk, and resends confirmed', async () => {
    showLocations(nodeSettings(), { resolvesToRoot: (path) => path === '/srv/to-root' });
    await userEvent.type(await addField(), '/srv/to-root');
    await userEvent.click(addButton());

    expect(await screen.findByText(WHOLE_DISK_PROMPT)).toBeInTheDocument();
    expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(1);
    expect(fakeBackend.calls('POST', LOCATIONS)[0].body).toEqual({ path: '/srv/to-root' });
    expect(screen.queryByText(NODE_SETTING_REFUSALS.confirm_whole_disk.message)).toBeNull();

    await userEvent.click(within(confirmationOf(screen.getByText(WHOLE_DISK_PROMPT))).getByRole('button', { name: /^allow the whole disk$/i }));

    await waitFor(() => expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(2));
    expect(fakeBackend.calls('POST', LOCATIONS)[1].body).toEqual({ path: '/srv/to-root', confirm_whole_disk: true });
    expect(await within(await nodeSection()).findByText('/srv/to-root')).toBeInTheDocument();
  });

  it('Cancel after the server asks sends nothing more', async () => {
    showLocations(nodeSettings(), { resolvesToRoot: (path) => path === '/srv/to-root' });
    await userEvent.type(await addField(), '/srv/to-root');
    await userEvent.click(addButton());
    await userEvent.click(within(confirmationOf(await screen.findByText(WHOLE_DISK_PROMPT))).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByText(WHOLE_DISK_PROMPT)).toBeNull());
    expect(fakeBackend.calls('POST', LOCATIONS)).toHaveLength(1);
    expect(within(await nodeSection()).queryByText('/srv/to-root')).toBeNull();
  });
});

describe('Portfolio settings: Node settings, removing a location', () => {
  beforeEach(() => fakeBackend.reset());

  it('shows a Remove button next to each location', async () => {
    showLocations(nodeSettings(savedList('/srv/code', '/mnt/archive')));
    for (const path of ['/srv/code', '/mnt/archive']) {
      expect(removeIn(await entryOf(path))).toBeInTheDocument();
    }
  });

  it('asks for the count first, then removes on confirm', async () => {
    const { backend } = showLocations(nodeSettings(savedList('/srv/code', '/mnt/archive')), { affected: () => 2 });
    const key = backend.state().allowed_locations.locations[0].key;
    await userEvent.click(removeIn(await entryOf('/srv/code')));

    const prompt = await screen.findByText(removalPrompt(2));
    expect(removalCalls().map((r) => r.path)).toEqual([`${LOCATIONS}/${key}/removal`]);
    expect(removeCalls()).toHaveLength(0);

    await userEvent.click(within(confirmationOf(prompt)).getByRole('button', { name: /^remove$/i }));

    await waitFor(() => expect(removeCalls().map((r) => r.path)).toEqual([`${LOCATIONS}/${key}`]));
    const section = await nodeSection();
    await waitFor(() => expect(within(section).queryByText('/srv/code')).toBeNull());
    expect(within(section).getByText('/mnt/archive')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(removalPrompt(2))).toBeNull());
  });

  it('says "1 of this node\'s projects lies" for one project', async () => {
    showLocations(nodeSettings(savedList('/srv/code')), { affected: () => 1 });
    await userEvent.click(removeIn(await entryOf('/srv/code')));

    expect(await screen.findByText(removalPrompt(1))).toBeInTheDocument();
  });

  it('says "0 of this node\'s projects lie" when none is affected', async () => {
    showLocations(nodeSettings(savedList('/srv/code')), { affected: () => 0 });
    await userEvent.click(removeIn(await entryOf('/srv/code')));

    expect(await screen.findByText(removalPrompt(0))).toBeInTheDocument();
  });

  it('Cancel sends nothing, and the count is asked again the next time', async () => {
    let affected = 3;
    showLocations(nodeSettings(savedList('/srv/code')), { affected: () => affected });
    await userEvent.click(removeIn(await entryOf('/srv/code')));
    await userEvent.click(within(confirmationOf(await screen.findByText(removalPrompt(3)))).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByText(removalPrompt(3))).toBeNull());
    expect(removeCalls()).toHaveLength(0);
    expect(within(await nodeSection()).getByText('/srv/code')).toBeInTheDocument();

    affected = 4;
    await userEvent.click(removeIn(await entryOf('/srv/code')));
    expect(await screen.findByText(removalPrompt(4))).toBeInTheDocument();
    expect(removalCalls()).toHaveLength(2);
    expect(removeCalls()).toHaveLength(0);
  });

  it('shows a refused count next to the location, opens no confirmation and removes nothing', async () => {
    const { backend } = showLocations(nodeSettings(savedList('/srv/code')), { affected: () => 2 });
    const key = backend.state().allowed_locations.locations[0].key;
    fakeBackend.on('GET', `${LOCATIONS}/${key}/removal`, { status: 422, data: NODE_SETTING_REFUSALS.location_not_listed });
    const entry = await entryOf('/srv/code');
    await userEvent.click(removeIn(entry));

    expect(await screen.findByText(NODE_SETTING_REFUSALS.location_not_listed.message)).toBeInTheDocument();
    expect(screen.queryByText(/of this node's projects/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^cancel$/i })).toBeNull();
    expect(removeCalls()).toHaveLength(0);
  });

  it('shows the generic message when the count cannot be fetched, opens no confirmation and removes nothing', async () => {
    const { backend } = showLocations(nodeSettings(savedList('/srv/code')), { affected: () => 2 });
    const key = backend.state().allowed_locations.locations[0].key;
    fakeBackend.on('GET', `${LOCATIONS}/${key}/removal`, { status: 500, data: { message_text: 'Server Error' } });
    await userEvent.click(removeIn(await entryOf('/srv/code')));

    expect(await screen.findByText(GENERIC_FAILURE)).toBeInTheDocument();
    expect(screen.queryByText(/of this node's projects/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^cancel$/i })).toBeNull();
    expect(removeCalls()).toHaveLength(0);
  });

  it('shows a refused removal under the list', async () => {
    const { backend } = showLocations(nodeSettings(savedList('/srv/code')), { affected: () => 2 });
    const key = backend.state().allowed_locations.locations[0].key;
    fakeBackend.on('DELETE', `${LOCATIONS}/${key}`, { status: 422, data: NODE_SETTING_REFUSALS.configured_locations_unsavable });
    await userEvent.click(removeIn(await entryOf('/srv/code')));
    await userEvent.click(within(confirmationOf(await screen.findByText(removalPrompt(2)))).getByRole('button', { name: /^remove$/i }));

    expect(await screen.findByText(NODE_SETTING_REFUSALS.configured_locations_unsavable.message)).toBeInTheDocument();
    expect(removeCalls()).toHaveLength(1);
    expect(within(await nodeSection()).getByText('/srv/code')).toBeInTheDocument();
  });

  it('without a node id shows no Remove button', async () => {
    showLocations(nodeSettingsNoNode(savedList('/srv/code')));
    const entry = await entryOf('/srv/code');
    expect(within(entry).queryByRole('button', { name: /^remove$/i })).toBeNull();
  });

  it('keeps the confirmations within 255 characters and names no configuration', async () => {
    showLocations(nodeSettings(savedList('/srv/code')), { affected: () => 1000000 });
    await userEvent.click(removeIn(await entryOf('/srv/code')));
    const removal = await screen.findByText(removalPrompt(1000000));
    for (const element of [removal]) {
      expect((element.textContent ?? '').length, element.textContent ?? '').toBeLessThanOrEqual(255);
    }
    expect(document.body.textContent ?? '').not.toMatch(/PROJECT_PORTFOLIO_/);
    expect(document.body.textContent ?? '').not.toMatch(/by its configuration/);
    await userEvent.click(within(confirmationOf(removal)).getByRole('button', { name: /^cancel$/i }));

    await userEvent.type(await addField(), '/');
    await userEvent.click(addButton());
    const wholeDisk = await screen.findByText(WHOLE_DISK_PROMPT);
    expect((wholeDisk.textContent ?? '').length).toBeLessThanOrEqual(255);
    expect(document.body.textContent ?? '').not.toMatch(/PROJECT_PORTFOLIO_/);
  });
});

describe('Portfolio settings: Node settings, resetting the allowed locations', () => {
  beforeEach(() => fakeBackend.reset());

  /** The Reset button between the "Allowed locations" subheading and the next one. */
  async function listResets(): Promise<HTMLElement[]> {
    const section = await nodeSection();
    const start = await within(section).findByRole('heading', { level: 3, name: /^allowed locations$/i });
    const next = within(section)
      .queryAllByRole('heading', { level: 3 })
      .find((h) => start.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING);
    return within(section)
      .queryAllByRole('button', { name: /^reset$/i })
      .filter((el) => start.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
      .filter((el) => !next || el.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  it('shows Reset for a list saved on this screen', async () => {
    showLocations(nodeSettings(savedList('/srv/code')));
    await entryOf('/srv/code');
    expect(await listResets()).toHaveLength(1);
  });

  it("shows no Reset for a list from the node's configuration", async () => {
    showLocations(nodeSettings({ allowed_locations: { source: 'configuration', max: 100, locations: [allowedLocation('/srv/code')] } }));
    await entryOf('/srv/code');
    expect(await listResets()).toHaveLength(0);
  });

  it('shows Reset for a saved empty list', async () => {
    showLocations(nodeSettings({ allowed_locations: { source: 'settings', max: 100, locations: [] } }));
    expect(await within(await nodeSection()).findByText(NO_LOCATIONS)).toBeInTheDocument();
    expect(await listResets()).toHaveLength(1);
  });

  it("resets the list with a DELETE and shows the node's configured list again", async () => {
    showLocations(nodeSettings(savedList('/srv/code')), { configuredLocations: [allowedLocation('/srv/configured')] });
    await entryOf('/srv/code');
    const [reset] = await listResets();
    await userEvent.click(reset);

    await waitFor(() => expect(fakeBackend.calls('DELETE', '/settings/node/allowed_locations')).toHaveLength(1));
    expect(removeCalls()).toHaveLength(0);
    const section = await nodeSection();
    expect(await within(section).findByText('/srv/configured')).toBeInTheDocument();
    expect(within(section).queryByText('/srv/code')).toBeNull();
    await waitFor(async () => expect(await locationSourceLabels(section)).toEqual([SOURCE_CONFIGURATION]));
    expect(await listResets()).toHaveLength(0);
  });

  it('without a node id shows no Reset for a saved list', async () => {
    showLocations(nodeSettingsNoNode(savedList('/srv/code')));
    await entryOf('/srv/code');
    expect(await listResets()).toHaveLength(0);
  });
});
