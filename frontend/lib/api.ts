import type { Api } from "./types";
import { httpApi } from "./http-api";
import { mockApi } from "@/mocks/mock-api";

/** Set NEXT_PUBLIC_USE_MOCKS=false to switch every screen to the real API. */
export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS !== "false";
export const api: Api = USE_MOCKS ? mockApi : httpApi;
