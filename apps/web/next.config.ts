import type { NextConfig } from "next";

// Cache Components is off on purpose: the team uses the classic SSG / ISR / SSR model
// (export const revalidate, fetch(..., { next: { revalidate } }), export const dynamic = 'force-dynamic').
const nextConfig: NextConfig = {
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
