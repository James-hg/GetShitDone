import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Both stop `next dev` writing AGENTS.md into the project. Agent instructions
  // live in the repository's CLAUDE.md, and upgrades get their own ticket.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
