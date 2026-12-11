import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Excel-import (max. 1 MB bestand) gaat via een server action; standaardlimiet is 1 MB inclusief overhead.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
};

export default nextConfig;
