"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry?: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="notice notice-error" role="alert">
      <h1>משהו השתבש בטעינת העמוד</h1>
      <p>התוכן שכבר פורסם לא נפגע. נסו שוב בעוד רגע.</p>
      {error.digest && (
        <p className="muted small">
          קוד שגיאה: <code dir="ltr">{error.digest}</code>
        </p>
      )}
      <button type="button" className="btn" onClick={() => (retry ? retry() : window.location.reload())}>
        נסו שוב
      </button>
    </div>
  );
}
