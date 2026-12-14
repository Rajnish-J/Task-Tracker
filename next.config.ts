import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // The food import screen posts files up to 2 MB of text (spec 4); the
      // default limit is 1 MB. Leaves headroom for multipart overhead.
      bodySizeLimit: "3mb",
    },
  },
};

export default nextConfig;
