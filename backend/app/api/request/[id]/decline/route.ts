import { declineRequest } from "../../../../../lib/answers";
import { route, type WithId } from "../../../../../lib/http";
import { seller } from "../../../../../lib/session";
import { later, syncMessages } from "../../../../../lib/telegram/alerts";

export const POST = route<WithId>(async (_, { params }) => {
  const user = await seller();
  const { id } = await params;
  if (await declineRequest(id, user.sellerId, user.id)) later(() => syncMessages(id));
});
