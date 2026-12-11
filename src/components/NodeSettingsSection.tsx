import { useState } from 'react';
import { useAddAllowedLocationMutation, useGetNodeSettingsQuery } from '../projectPortfolioApi';
import { refusalMessage } from './formatting';
import type { LocationStatus, NodeSettingsType, SettingSource } from '../types';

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

/**
 * This node's portfolio settings. It has its own query, so it is shown
 * whatever the Analysis model section's state. Without a node id the values
 * are shown read only, with the setup sentence.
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
        </>
      )}
    </section>
  );
}
