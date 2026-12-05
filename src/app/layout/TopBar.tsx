export function TopBar() {
  return (
    <header className="cf-topbar">
      <div className="cf-brand">ClipForge</div>
      <div className="cf-actions">
        <button type="button" disabled>
          Undo
        </button>
        <button type="button" disabled>
          Redo
        </button>
        <button type="button" disabled>
          Export
        </button>
      </div>
    </header>
  );
}
