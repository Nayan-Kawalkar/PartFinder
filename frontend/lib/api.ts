import type { Api } from "./types";
import { httpApi } from "./http-api";
import { mockApi, saveIdentify } from "@/mocks/mock-api";

/** Set NEXT_PUBLIC_USE_MOCKS=false to switch every screen to the real API. */
export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS !== "false";
/** Real photo reading (see backend/). Can be on while everything else is still demo data. */
export const USE_AI = !USE_MOCKS || process.env.NEXT_PUBLIC_USE_AI === "true";
/** Shows "Use the demo account". With the real API, the backend also needs DEMO_PASSWORD. */
export const DEMO_LOGIN = USE_MOCKS || process.env.NEXT_PUBLIC_DEMO_LOGIN === "true";

const demoWithAi: Api = {
  ...mockApi,
  async identify(input) {
    if (!input.photoUrl) return mockApi.identify(input); // a sample without a photo has nothing to read
    return saveIdentify({ ...(await httpApi.identify(input)), photoUrl: input.photoUrl });
  },
};

export const api: Api = !USE_MOCKS ? httpApi : USE_AI ? demoWithAi : mockApi;
