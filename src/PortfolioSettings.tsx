import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  useClearAnalysisModelMutation,
  useGetAnalysisSettingsQuery,
  useGetModelTestQuery,
  useSaveAnalysisModelMutation,
  useTestAnalysisModelMutation,
} from './projectPortfolioApi';
import { PORTFOLIO_PATH, formatRelative, refusalMessage } from './components/formatting';
import { NodeSettingsSection } from './components/NodeSettingsSection';
import type { AnalysisSettingType, AnalysisSettingsType, ModelTestType } from './types';

const NOTHING_CHOSEN = 'No analysis model is chosen on this node.';
const SERVER_GONE = 'The chosen model server no longer exists on this node. Choose another.';
const MODEL_NOT_LISTED = 'The chosen model is no longer listed on its server.';
const HELP_LINE =
  'Project material (README, manifests, top-level names, commit subjects, diff statistics and changed file names) is sent only to the server and model chosen here. If that server redirects a request elsewhere, the request may follow it, so choose a server you trust.';

/** Poll the latest Test every 2 s while it is queued or running. */
const TEST_POLLING_INTERVAL = 2_000;

function testRunning(test: ModelTestType | null | undefined): boolean {
  return test?.state === 'queued' || test?.state === 'running';
}

function CurrentSetting({ setting }: { setting: AnalysisSettingType | null }) {
  if (!setting) return <p className="mb-4">{NOTHING_CHOSEN}</p>;
  if (!setting.server_exists) return <p className="mb-4 has-text-warning-dark">{SERVER_GONE}</p>;
  return (
    <div className="mb-4">
      <p>
        Analysis model: {setting.server_name} · {setting.model}, changed {formatRelative(setting.changed_at)}
      </p>
      {!setting.model_listed && <p className="has-text-warning-dark">{MODEL_NOT_LISTED}</p>}
    </div>
  );
}

function TestResult({ test }: { test: ModelTestType }) {
  const style = test.state === 'succeeded' ? 'has-text-success' : test.state === 'failed' || test.state === 'abandoned' ? 'has-text-danger' : '';
  return (
    <div className="mt-3">
      <p className="is-size-7 has-text-grey">
        Last test: {test.server_name ?? 'a model server that no longer exists'} · {test.model}
      </p>
      <p className={style}>{test.message}</p>
    </div>
  );
}

/** The server select, the model select, Save, Clear and Test, and the latest Test's result. */
function Controls({ settings }: { settings: AnalysisSettingsType }) {
  const setting = settings.setting;
  const savedServer = setting?.server_exists ? setting.server_id : '';
  const savedModel = setting?.server_exists && setting.model_listed ? setting.model : '';

  const [serverId, setServerId] = useState(savedServer);
  const [model, setModel] = useState(savedModel);
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    setServerId(savedServer);
    setModel(savedModel);
  }, [savedServer, savedModel, setting?.changed_at]);

  // The Test this screen asked for: 'sent' while the request is in flight, then the queued test,
  // until a finished test at least as new is shown. Polling starts when Test is pressed rather
  // than when the running test is first shown, so the first poll is not a render late.
  const [awaited, setAwaited] = useState<'sent' | ModelTestType | null>(null);
  const [latestRunning, setLatestRunning] = useState(false);
  const polling = latestRunning || awaited !== null;
  const { data: latestTest } = useGetModelTestQuery(undefined, { pollingInterval: polling ? TEST_POLLING_INTERVAL : 0 });
  const running = testRunning(latestTest);
  useEffect(() => setLatestRunning(running), [running]);
  useEffect(() => {
    if (awaited === null || awaited === 'sent' || !latestTest || running) return;
    if (latestTest.id === awaited.id || (latestTest.queued_at ?? '') > (awaited.queued_at ?? '')) setAwaited(null);
  }, [awaited, latestTest, running]);

  const [saveAnalysisModel, save] = useSaveAnalysisModelMutation();
  const [clearAnalysisModel, clear] = useClearAnalysisModelMutation();
  const [testAnalysisModel, test] = useTestAnalysisModelMutation();

  const server = settings.servers.find((s) => s.id === serverId);
  const complete = serverId !== '' && model !== '';
  const changed = serverId !== (setting?.server_id ?? '') || model !== (setting?.model ?? '');
  const testing = running || awaited !== null || test.isLoading;

  /** Run a request and show its refusal. */
  async function attempt(action: () => Promise<unknown>) {
    setRefusal(null);
    try {
      await action();
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  async function startTest() {
    setRefusal(null);
    setAwaited('sent');
    try {
      setAwaited(await testAnalysisModel({ server_id: serverId, model }).unwrap());
    } catch (error) {
      setAwaited(null);
      setRefusal(refusalMessage(error));
    }
  }

  return (
    <div className="mb-4">
      <div className="field">
        <label className="label" htmlFor="analysis-model-server">
          Model server
        </label>
        <div className="control">
          <div className="select">
            <select
              id="analysis-model-server"
              value={serverId}
              onChange={(e) => {
                setServerId(e.target.value);
                setModel('');
              }}
            >
              <option value="">Choose a server</option>
              {settings.servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="help">{HELP_LINE}</p>
      </div>

      <div className="field">
        <label className="label" htmlFor="analysis-model-model">
          Model
        </label>
        <div className="control">
          <div className="select">
            <select id="analysis-model-model" value={model} onChange={(e) => setModel(e.target.value)} disabled={!server}>
              <option value="">Choose a model</option>
              {(server?.models ?? []).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="buttons">
        {complete && changed && (
          <button
            className="button is-primary"
            type="button"
            disabled={save.isLoading}
            onClick={() => void attempt(() => saveAnalysisModel({ server_id: serverId, model }).unwrap())}
          >
            Save
          </button>
        )}
        {setting && (
          <button
            className="button is-danger is-outlined"
            type="button"
            disabled={clear.isLoading}
            onClick={() => void attempt(() => clearAnalysisModel().unwrap())}
          >
            Clear
          </button>
        )}
        <button
          className="button"
          type="button"
          disabled={!complete || testing}
          onClick={() => void startTest()}
        >
          {testing ? 'Testing…' : 'Test'}
        </button>
      </div>

      {refusal && <p className="help is-danger">{refusal}</p>}
      {latestTest && <TestResult test={latestTest} />}
    </div>
  );
}

/** This node's analysis model (choose, save, clear and test it) and its node settings. */
export function PortfolioSettings() {
  const { data: settings, isLoading, isError } = useGetAnalysisSettingsQuery();

  return (
    <div className="section">
      <h1 className="title">Portfolio settings</h1>
      <p className="mb-4">
        <Link to={PORTFOLIO_PATH}>Back to the Portfolio</Link>
      </p>

      <h2 className="title is-5">Analysis model</h2>
      {isLoading && <p>Loading…</p>}
      {isError && !settings && <p className="has-text-danger">The settings could not be loaded.</p>}
      {settings && (
        <>
          <CurrentSetting setting={settings.setting} />
          {settings.setup_sentence !== null ? <p className="mb-4">{settings.setup_sentence}</p> : <Controls settings={settings} />}
          <p className="has-text-grey">
            {`At most ${settings.limits.per_run} model requests per minute's run and ${settings.limits.per_day} per day on this node, for descriptions and change notes together. The node owner can change these in the node's configuration.`}
          </p>
        </>
      )}

      <NodeSettingsSection />
    </div>
  );
}
