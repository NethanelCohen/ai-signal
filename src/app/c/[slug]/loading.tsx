export default function LoadingCapability() {
  return (
    <div className="page-loading" role="status" aria-live="polite">
      <span className="spin spin-lg" aria-hidden="true" />
      <span className="muted">טוען את היכולת…</span>
    </div>
  );
}
