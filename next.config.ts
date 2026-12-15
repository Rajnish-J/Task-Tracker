import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // The food import screen posts files up to 2 MB of text (spec 4), and the
      // finance import posts workbooks up to 5 MB (spec 12); the default limit
      // is 1 MB. Leaves headroom for multipart overhead and the decisions.
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
