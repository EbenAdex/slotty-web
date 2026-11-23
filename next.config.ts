import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["msw"], // Prevents Webpack server pass from inspecting msw/browser
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default String(process.env.ANALYZE) === "true"
  ? withBundleAnalyzer(nextConfig)
  : nextConfig;