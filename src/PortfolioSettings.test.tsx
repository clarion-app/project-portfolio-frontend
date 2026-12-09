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
  NO_SERVERS_SENTENCE,
  REFUSALS,
  TEST_MESSAGES,
  UNAVAILABLE_SENTENCE,
  modelTest,
  settingsModelNotListed,
  settingsNoServers,
  settingsServerGone,
  settingsSet,
  settingsUnavailable,
  settingsUnset,
} from './testing/fixtures';
import { PortfolioSettings } from './PortfolioSettings';
import type { AnalysisSettingsType, ModelTestState, ModelTestType } from './types';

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
        "At most 7 model requests per minute's run and 31 per day on this node, for descriptions and change notes together. The node owner can change these in the node's configuration.",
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
