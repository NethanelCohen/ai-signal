"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "השבוע" },
  { href: "/catalog", label: "קטלוג" },
  { href: "/rankings", label: "דירוג" },
  { href: "/archive", label: "ארכיון" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="ניווט ראשי">
      <ul className="nav-list">
        {LINKS.map((l) => {
          const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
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
