import type { NextConfig } from "next";

const apiOrigin = process.env.STOCKWISE_API_ORIGIN ?? "https://stockwise-api-ahn2.onrender.com";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;