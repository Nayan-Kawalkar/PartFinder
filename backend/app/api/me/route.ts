import type { Session } from "@/lib/types";
import { route } from "../../../lib/http";
import { signedIn } from "../../../lib/session";

export const GET = route(async (): Promise<Session> => {
  const { name, email, factoryId, sellerId, admin } = await signedIn();
  return { name, email, factoryId, sellerId, admin };
});
