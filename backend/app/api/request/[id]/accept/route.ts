import { acceptRequest } from "../../../../../lib/answers";
import { body, route, type WithId } from "../../../../../lib/http";
import { Accept } from "../../../../../lib/schemas";
import { seller } from "../../../../../lib/session";
import { later, syncMessages } from "../../../../../lib/telegram/alerts";

/** First shop wins. `won: false` means another shop was faster, or the request is closed. */
export const POST = route<WithId>(async (request, { params }) => {
  const user = await seller();
  const { id } = await params;
  const won = await acceptRequest(id, user.sellerId, user.id, Accept.parse(await body(request)));
  later(() => syncMessages(id)); // the other shops' Telegram alerts now say "Already taken"
  return { won };
});
