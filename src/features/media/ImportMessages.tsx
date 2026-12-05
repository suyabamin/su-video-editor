import { useEditorStore } from '../../store/editorStore.ts';

export function ImportMessages() {
  const importErrors = useEditorStore((s) => s.importErrors);
  const importWarnings = useEditorStore((s) => s.importWarnings);
  const clearImportMessages = useEditorStore((s) => s.clearImportMessages);

  if (importErrors.length === 0 && importWarnings.length === 0) {
    return null;
  }

  return (
    <div className="cf-import-messages">
      {importErrors.length > 0 && (
        <div role="alert" className="cf-msg cf-msg-error">
          {importErrors.map((err, idx) => (
            <div key={idx}>{err}</div>
          ))}
        </div>
      )}
      {importWarnings.length > 0 && (
        <div role="status" className="cf-msg cf-msg-warning">
          {importWarnings.map((warn, idx) => (
            <div key={idx}>{warn}</div>
          ))}
        </div>
      )}
      <button type="button" className="cf-btn cf-btn-dismiss" onClick={clearImportMessages}>
        Dismiss
      </button>
    </div>
  );
}
