/** Confirmation before removing a project (FR-028): nothing on disk is touched. */
export function RemoveDialog({ name, onConfirm, onCancel, busy }: { name: string; onConfirm: () => void; onCancel: () => void; busy: boolean }) {
  return (
    <div className="modal is-active" role="dialog" aria-modal="true" aria-labelledby="remove-project-title">
      <div className="modal-background" onClick={onCancel} />
      <div className="modal-card">
        <header className="modal-card-head">
          <p className="modal-card-title" id="remove-project-title">Remove {name}?</p>
        </header>
        <section className="modal-card-body">
          <p>
            This takes the project and everything stored about it out of the portfolio on all your nodes. Nothing on disk is
            touched.
          </p>
        </section>
        <footer className="modal-card-foot buttons">
          <button className="button is-danger" type="button" onClick={onConfirm} disabled={busy}>
            Remove project
          </button>
          <button className="button" type="button" onClick={onCancel}>
            Cancel
          </button>
        </footer>
      </div>
    </div>
  );
}
