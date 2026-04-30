import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  serverExternalPackages: ['node-netflowv9', 'ws'],
  allowedDevOrigins: ['localhost', '127.0.0.1', '0.0.0.0'],
};

export default nextConfig;
