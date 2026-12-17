import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// This computer's own network addresses, so `npm run dev` also works from a phone on the same Wi-Fi. Development only.
const ownAddresses = Object.values(networkInterfaces()).flatMap((list) => list ?? []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => i.address);

// The browser only ever talks to this app. Calls to /api are passed on to the backend, so there is one link and no keys here.
const backend = process.env.BACKEND_URL || (process.env.NODE_ENV === "development" ? "http://127.0.0.1:4000" : "");

const config: NextConfig = {
  turbopack: { root: __dirname },
  allowedDevOrigins: ownAddresses,
  rewrites: async () => (backend ? [{ source: "/api/:path*", destination: `${backend.replace(/\/$/, "")}/api/:path*` }] : []),
};
export default config;
