import type { NextConfig } from "next";

/**
 * CleanSheet runs in the browser only, so it is built as a static export:
 * `next build` writes plain HTML, CSS and JavaScript to `out/`, for any static host.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
