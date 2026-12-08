"use client";

import { useLinkStatus } from "next/link";

/** "נסו ←" that turns into a spinner while the capability page loads. */
export function TileGo() {
  const { pending } = useLinkStatus();
  return (
    <span className={pending ? "tile-go is-pending" : "tile-go"} aria-hidden="true">
      {pending ? (
        <>
          <span className="spin" /> פותח
        </>
      ) : (
        "נסו ←"
      )}
    </span>
  );
}
