import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Legacy URLs from before the HR / candidate area split.
  async redirects() {
    return [
      { source: "/dashboard", destination: "/hr/dashboard", permanent: false },
      { source: "/jobs", destination: "/hr/jobs", permanent: false },
      { source: "/apply", destination: "/portal/jobs", permanent: false },
      // The anonymous apply form was replaced by signed-in Browse Jobs → Apply (Phase 5).
      { source: "/portal/apply", destination: "/portal/jobs", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
