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
      { source: "/apply", destination: "/portal/apply", permanent: false },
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
