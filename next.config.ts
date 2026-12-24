import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Preserve the project's existing agent instructions when running next dev.
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
  poweredByHeader: false,
};

export default nextConfig;
