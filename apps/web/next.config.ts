import type { NextConfig } from "next";

// Read when the app is built: the address of the API to forward to.
const apiOrigin = process.env.API_ORIGIN || "http://localhost:8080";

const nextConfig: NextConfig = {
  // The browser reaches the API through this app's own address (ADR 0004).
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
  // Both stop `next dev` writing AGENTS.md into the project. Agent instructions
  // live in the repository's CLAUDE.md, and upgrades get their own ticket.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
