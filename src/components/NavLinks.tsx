"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "משימות" },
  { href: "/week", label: "השבוע" },
  { href: "/catalog", label: "קטלוג" },
  { href: "/rankings", label: "דירוג" },
  { href: "/archive", label: "ארכיון" },
];

function Nav({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="ניווט ראשי">
      <ul className="nav-list">
        {LINKS.map((l) => {
          const active = pathname !== null && (l.href === "/" ? pathname === "/" : pathname.startsWith(l.href));
          return (
            <li key={l.href}>
              <Link href={l.href} aria-current={active ? "page" : undefined} className="nav-link">
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ActiveNav() {
  return <Nav pathname={usePathname()} />;
}

/** Static links prerender instantly; the active-page highlight streams in. */
export function NavLinks() {
  return (
    <Suspense fallback={<Nav pathname={null} />}>
      <ActiveNav />
    </Suspense>
  );
}
