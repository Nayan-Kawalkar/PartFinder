import path from "node:path";
import type { NextConfig } from "next";

// The repo root, not this folder: the shared types and the demo catalogue live in ../frontend.
const root = path.join(__dirname, "..");
const config: NextConfig = { turbopack: { root }, outputFileTracingRoot: root, poweredByHeader: false };
export default config;
