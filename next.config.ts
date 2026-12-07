import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // the catalog merged into the dashboard (one tab); query (?q, ?category) is carried over
  async redirects() {
    return [{ source: "/catalog", destination: "/", permanent: false }];
  },
};

export default nextConfig;
