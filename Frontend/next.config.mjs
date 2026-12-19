import { backendRewrites } from "./utility/api/backendRewrites.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  rewrites: async () => backendRewrites(),
};

export default nextConfig;
