import { useEffect, useState } from 'react';
import {
  useAddAllowedLocationMutation,
  useGetNodeSettingsQuery,
  useLazyGetLocationRemovalQuery,
  useRemoveAllowedLocationMutation,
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

/** The question asked before saving a location that allows the whole disk. */
export const WHOLE_DISK_PROMPT =
  'This allows the whole disk: every directory on this node can be added as a project. Allow the whole disk?';

/** The question asked before removing a location, with this node's projects only it allows. */
export function removalPrompt(affected: number): string {
  const lie = affected === 1 ? 'lies' : 'lie';
  return `${affected} of this node's projects ${lie} under this location and under no other allowed location. They keep their records and will be refused at their next check. Remove it?`;
}

/**
 * The typed path as the server normalises it before deciding: surrounding
 * U+0020 spaces trimmed (nothing else), runs of "/" collapsed, a trailing
 * "/" dropped unless the whole path is "/".
 */
export function normaliseLocation(typed: string): string {
  const collapsed = typed.replace(/^ +| +$/g, '').replace(/\/{2,}/g, '/');
  return collapsed.length > 1 && collapsed.endsWith('/') ? collapsed.slice(0, -1) : collapsed;
}

/** A question with its confirming button and Cancel. */
function Confirmation({
  id,
  question,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  id: string;
  question: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="modal is-active" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="modal-background" onClick={onCancel} />
      <div className="modal-card">
        <section className="modal-card-body">
          <p id={id}>{question}</p>
        </section>
        <footer className="modal-card-foot buttons">
          <button className="button is-danger" type="button" onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </button>
          <button className="button" type="button" onClick={onCancel}>
            Cancel
          </button>
        </footer>
      </div>
    </div>
  );
}

function isWholeDiskQuestion(error: unknown): boolean {
  return (error as { data?: { reason?: unknown } } | undefined)?.data?.reason === 'confirm_whole_disk';
}

/**
 * The Add field and button, with the refusal of the last add under the
 * field. A path that is the root directory (as the server normalises it)
 * asks before any request; a path the server finds resolves to the root
 * asks when the server says so. Only "Allow the whole disk" sends it
 * confirmed; Cancel sends nothing.
 */
function AddLocation() {
  const [path, setPath] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const [askWholeDisk, setAskWholeDisk] = useState<string | null>(null);
  const [addAllowedLocation, add] = useAddAllowedLocationMutation();

  async function send(typed: string, confirmWholeDisk: boolean) {
    setRefusal(null);
    try {
      await addAllowedLocation(confirmWholeDisk ? { path: typed, confirm_whole_disk: true } : { path: typed }).unwrap();
      setAskWholeDisk(null);
      setPath('');
    } catch (error) {
      setAskWholeDisk(null);
      if (!confirmWholeDisk && isWholeDiskQuestion(error)) {
        setAskWholeDisk(typed);
      } else {
        setRefusal(refusalMessage(error));
      }
    }
  }

  function submit() {
    setRefusal(null);
    if (normaliseLocation(path) === '/') {
      setAskWholeDisk(path);
      return;
    }
    void send(path, false);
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
          <button className="button is-primary" type="button" disabled={add.isLoading} onClick={submit}>
            Add
          </button>
        </div>
      </div>
      {refusal && <p className="help is-danger">{refusal}</p>}
      {askWholeDisk !== null && (
        <Confirmation
          id="node-settings-whole-disk"
          question={WHOLE_DISK_PROMPT}
          confirmLabel="Allow the whole disk"
          busy={add.isLoading}
          onConfirm={() => void send(askWholeDisk, true)}
          onCancel={() => setAskWholeDisk(null)}
        />
      )}
    </div>
  );
}

/**
 * The list's source label and, for a list saved on this screen, its Reset,
 * which returns the list to the node's configuration.
 */
function LocationsSource({ source, editable }: { source: SettingSource; editable: boolean }) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [resetNodeSetting, reset] = useResetNodeSettingMutation();

  async function submit() {
    setRefusal(null);
    try {
      await resetNodeSetting('allowed_locations').unwrap();
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  return (
    <>
      <p className="is-size-7 has-text-grey mb-2">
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

function AllowedLocations({ settings }: { settings: NodeSettingsType }) {
  const { source, locations } = settings.allowed_locations;
  const editable = settings.node_configured;
  const [countRefusal, setCountRefusal] = useState<{ key: string; message: string } | null>(null);
  const [asking, setAsking] = useState<{ key: string; affected: number } | null>(null);
  const [removeRefusal, setRemoveRefusal] = useState<string | null>(null);
  const [getLocationRemoval, count] = useLazyGetLocationRemovalQuery();
  const [removeAllowedLocation, remove] = useRemoveAllowedLocationMutation();

  // Each Remove asks the server for the count afresh; a refused or failed
  // count is shown next to the location and nothing more happens.
  async function askToRemove(key: string) {
    setCountRefusal(null);
    setRemoveRefusal(null);
    setAsking(null);
    try {
      const removal = await getLocationRemoval(key).unwrap();
      setAsking({ key, affected: removal.affected_projects });
    } catch (error) {
      setCountRefusal({ key, message: refusalMessage(error) });
    }
  }

  async function confirmRemoval(key: string) {
    setRemoveRefusal(null);
    try {
      await removeAllowedLocation(key).unwrap();
    } catch (error) {
      setRemoveRefusal(refusalMessage(error));
    }
    setAsking(null);
  }

  return (
    <div className="mb-4">
      <h3 className="title is-6">Allowed locations</h3>
      <LocationsSource source={source} editable={editable} />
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
              {editable && (
                <button
                  className="button is-small is-text ml-2"
                  type="button"
                  disabled={count.isFetching || remove.isLoading}
                  onClick={() => void askToRemove(location.key)}
                >
                  Remove
                </button>
              )}
              {countRefusal?.key === location.key && <p className="help is-danger">{countRefusal.message}</p>}
            </li>
          ))}
        </ul>
      )}
      {removeRefusal && <p className="help is-danger mb-3">{removeRefusal}</p>}
      {asking !== null && (
        <Confirmation
          id="node-settings-remove-location"
          question={removalPrompt(asking.affected)}
          confirmLabel="Remove"
          busy={remove.isLoading}
          onConfirm={() => void confirmRemoval(asking.key)}
          onCancel={() => setAsking(null)}
        />
      )}
      {editable && <AddLocation />}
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
