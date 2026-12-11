import { useEffect, useState } from 'react';
import {
  useAddAllowedLocationMutation,
  useGetNodeSettingsQuery,
  useResetNodeSettingMutation,
  useSaveNodeSettingMutation,
} from '../projectPortfolioApi';
import { refusalMessage } from './formatting';
import type {
  BooleanSettingType,
  LocationStatus,
  NodeSettingsType,
  NumberSettingType,
  ScalarSettingName,
  SettingSource,
} from '../types';

const NO_LOCATIONS = 'No locations are allowed on this node.';

export const SOURCE_LABELS: Record<SettingSource, string> = {
  settings: 'Set on this screen',
  configuration: "From the node's configuration",
};

export const STATUS_LABELS: Record<LocationStatus, string> = {
  directory: 'Found',
  not_found: 'Not found on this node',
  not_directory: 'Not a directory on this node',
};

/** The Add field and button, with the refusal of the last add under the field. */
function AddLocation() {
  const [path, setPath] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const [addAllowedLocation, add] = useAddAllowedLocationMutation();

  async function submit() {
    setRefusal(null);
    try {
      await addAllowedLocation({ path }).unwrap();
      setPath('');
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  return (
    <div className="field">
      <label className="label" htmlFor="node-settings-add-location">
        Add a location
      </label>
      <div className="field has-addons">
        <div className="control is-expanded">
          <input
            id="node-settings-add-location"
            className="input"
            type="text"
            value={path}
            onChange={(e) => setPath(e.target.value)}
          />
        </div>
        <div className="control">
          <button className="button is-primary" type="button" disabled={add.isLoading} onClick={() => void submit()}>
            Add
          </button>
        </div>
      </div>
      {refusal && <p className="help is-danger">{refusal}</p>}
    </div>
  );
}

function AllowedLocations({ settings }: { settings: NodeSettingsType }) {
  const { source, locations } = settings.allowed_locations;
  return (
    <div className="mb-4">
      <h3 className="title is-6">Allowed locations</h3>
      <p className="is-size-7 has-text-grey mb-2">{SOURCE_LABELS[source]}</p>
      {locations.length === 0 ? (
        <p className="mb-3">{NO_LOCATIONS}</p>
      ) : (
        <ul className="mb-3">
          {locations.map((location) => (
            <li key={location.key}>
              <span className="is-family-monospace">{location.path}</span>{' '}
              <span className={location.status === 'directory' ? 'has-text-success' : 'has-text-warning-dark'}>
                {STATUS_LABELS[location.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
      {settings.node_configured && <AddLocation />}
    </div>
  );
}

type NumberSettingName = Exclude<ScalarSettingName, 'pull_enabled'>;

const NUMBER_LABELS: Record<NumberSettingName, string> = {
  pull_interval_minutes: 'Pull interval (minutes)',
  scan_interval_minutes: 'Scan interval (minutes)',
  requests_per_run: 'Model requests per run',
  requests_per_day: 'Model requests per day',
};

/** The setting's source label, its Reset (only when saved and editable) and the refusal of its last change. */
function SettingFooter({
  name,
  source,
  editable,
  refusal,
  onRefusal,
}: {
  name: ScalarSettingName;
  source: SettingSource;
  editable: boolean;
  refusal: string | null;
  onRefusal: (message: string | null) => void;
}) {
  const [resetNodeSetting, reset] = useResetNodeSettingMutation();

  async function submit() {
    onRefusal(null);
    try {
      await resetNodeSetting(name).unwrap();
    } catch (error) {
      onRefusal(refusalMessage(error));
    }
  }

  return (
    <>
      <p className="is-size-7 has-text-grey">
        <span>{SOURCE_LABELS[source]}</span>
        {editable && source === 'settings' && (
          <button
            className="button is-small is-text ml-2"
            type="button"
            disabled={reset.isLoading}
            onClick={() => void submit()}
          >
            Reset
          </button>
        )}
      </p>
      {refusal && <p className="help is-danger">{refusal}</p>}
    </>
  );
}

/** The node's pulling switch, saved as soon as it changes. */
function PullingSwitch({ setting, editable }: { setting: BooleanSettingType; editable: boolean }) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saveNodeSetting, save] = useSaveNodeSettingMutation();

  async function submit(value: boolean) {
    setRefusal(null);
    try {
      await saveNodeSetting({ setting: 'pull_enabled', value }).unwrap();
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  return (
    <div className="field">
      <label className="checkbox">
        <input
          type="checkbox"
          className="mr-2"
          checked={setting.value}
          disabled={!editable || save.isLoading}
          onChange={(e) => void submit(e.target.checked)}
        />
        Pull git projects on this node
      </label>
      <SettingFooter name="pull_enabled" source={setting.source} editable={editable} refusal={refusal} onRefusal={setRefusal} />
    </div>
  );
}

/**
 * One number setting with its own Save. The value is sent as typed; the
 * server decides whether it is valid (min and max are for display only, and
 * Save is a plain button, so the browser never blocks the request).
 */
function NumberSetting({
  name,
  setting,
  editable,
}: {
  name: NumberSettingName;
  setting: NumberSettingType;
  editable: boolean;
}) {
  const [text, setText] = useState(String(setting.value));
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saveNodeSetting, save] = useSaveNodeSettingMutation();
  const id = `node-settings-${name.replace(/_/g, '-')}`;

  // Show the value in effect again whenever it (or its source) changes.
  useEffect(() => {
    setText(String(setting.value));
  }, [setting.value, setting.source]);

  async function submit() {
    setRefusal(null);
    try {
      await saveNodeSetting({ setting: name, value: text }).unwrap();
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {NUMBER_LABELS[name]}
      </label>
      <div className="field has-addons mb-1">
        <div className="control">
          <input
            id={id}
            className="input"
            type="number"
            min={setting.min}
            max={setting.max}
            step={1}
            value={text}
            disabled={!editable}
            readOnly={!editable}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        {editable && (
          <div className="control">
            <button className="button is-primary" type="button" disabled={save.isLoading} onClick={() => void submit()}>
              Save
            </button>
          </div>
        )}
      </div>
      <SettingFooter name={name} source={setting.source} editable={editable} refusal={refusal} onRefusal={setRefusal} />
    </div>
  );
}

function Pulling({ settings }: { settings: NodeSettingsType }) {
  const editable = settings.node_configured;
  return (
    <div className="mb-4">
      <h3 className="title is-6">Pulling</h3>
      <PullingSwitch setting={settings.pull_enabled} editable={editable} />
      <NumberSetting name="pull_interval_minutes" setting={settings.pull_interval_minutes} editable={editable} />
    </div>
  );
}

function ChecksAndModelRequests({ settings }: { settings: NodeSettingsType }) {
  const editable = settings.node_configured;
  return (
    <div className="mb-4">
      <h3 className="title is-6">Checks and model requests</h3>
      {(['scan_interval_minutes', 'requests_per_run', 'requests_per_day'] as const).map((name) => (
        <NumberSetting key={name} name={name} setting={settings[name]} editable={editable} />
      ))}
    </div>
  );
}

/**
 * This node's portfolio settings. It has its own query, so it is shown
 * whatever the Analysis model section's state. Without a node id the values
 * are shown read only, with the setup sentence, and no Save, Reset or Add.
 */
export function NodeSettingsSection() {
  const { data: settings, isLoading, isError } = useGetNodeSettingsQuery();

  return (
    <section className="mt-5">
      <h2 className="title is-5">Node settings</h2>
      {isLoading && <p>Loading…</p>}
      {isError && !settings && <p className="has-text-danger">The node settings could not be loaded.</p>}
      {settings && (
        <>
          {settings.setup_sentence !== null && <p className="mb-4">{settings.setup_sentence}</p>}
          <AllowedLocations settings={settings} />
          <Pulling settings={settings} />
          <ChecksAndModelRequests settings={settings} />
        </>
      )}
    </section>
  );
}
