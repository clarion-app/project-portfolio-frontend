import { Link } from 'react-router-dom';
import type { AnalysisModelMeta } from '../types';
import { SETTINGS_PATH } from './formatting';

const SERVER_GONE = 'The chosen model server no longer exists on this node. Choose another in Settings.';
const UNAVAILABLE = 'The assistant is not installed on this node, so no analysis model can be chosen here.';

/** Why descriptions cannot be written on this node, from `meta.analysis_model`; nothing when a model is set. */
export function AnalysisBanner({ state }: { state: AnalysisModelMeta | undefined }) {
  if (state === 'unset') {
    return (
      <p className="notification is-warning is-light">
        No analysis model is chosen on this node, so project descriptions are pending. Choose one in <Link to={SETTINGS_PATH}>Settings</Link>.
      </p>
    );
  }
  if (state === 'server_gone') return <p className="notification is-warning is-light">{SERVER_GONE}</p>;
  if (state === 'unavailable') return <p className="notification is-light">{UNAVAILABLE}</p>;
  return null;
}
