import { Suspense } from "react";
import { connection } from "next/server";
import { isDbConfigured } from "@/lib/db";

export function Loading({ label = "טוען…" }: { label?: string }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
      <div className="skeleton" aria-hidden="true" />
      <div className="skeleton short" aria-hidden="true" />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty" role="note">
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}

export function NotConfigured() {
  return (
    <div className="notice" role="alert">
      <p>
        <strong>האתר עדיין לא מחובר למסד הנתונים.</strong> התוכן יופיע כאן מיד אחרי הגדרת <code dir="ltr">DATABASE_URL</code> והרצת
        המיגרציות.
      </p>
    </div>
  );
}

async function DbGate({ children }: { children: React.ReactNode }) {
  await connection(); // decide at request time, never bake "not configured" into the build
  if (!isDbConfigured()) return <NotConfigured />;
  return <>{children}</>;
}

/** Render children only when the DB is configured (checked per request). */
export function RequireDb({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <DbGate>{children}</DbGate>
    </Suspense>
  );
}
