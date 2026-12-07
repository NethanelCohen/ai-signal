"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "דאשבורד", match: (p: string) => p === "/" || p.startsWith("/c/") || p.startsWith("/topics/") || p.startsWith("/do/") },
];

function Nav({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="ניווט ראשי">
      <ul className="nav-list">
        {LINKS.map((l) => {
          const active = pathname !== null && l.match(pathname);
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

/** One tab only (owner decision). Static links prerender instantly; the active highlight streams in. */
export function NavLinks() {
  return (
    <Suspense fallback={<Nav pathname={null} />}>
      <ActiveNav />
    </Suspense>
  );
}
