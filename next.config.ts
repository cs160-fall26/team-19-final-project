import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Reads its city list from a file beside its own code, so it must not be bundled.
  serverExternalPackages: ["all-the-cities"],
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
