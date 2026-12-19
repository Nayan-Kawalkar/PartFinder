-- Telegram: shops get urgent requests in a chat and accept them there (APP_SPEC A4, D2, D3, E3, I3).
-- Run with `npm run db:migrate` in backend/. It adds, and turns one empty column into a number (below). It is one
-- transaction, so a failure changes nothing.
begin;

-- ---------- Which chat belongs to which shop ----------

-- A chat belongs to one shop at a time. Null = no Telegram, so no alerts (the dashboard shows the yellow banner).
-- The live database already had telegram_chat_id from an earlier try, as empty text, next to telegram_link_token and
-- telegram_link_expires_at (which this file leaves alone). Either way it ends up a number. Text that is not a number
-- would stop this file, and nothing would change.
alter table public.sellers add column if not exists telegram_chat_id bigint;
alter table public.sellers alter column telegram_chat_id type bigint using telegram_chat_id::bigint;
alter table public.sellers add constraint sellers_telegram_chat_id_key unique (telegram_chat_id);
alter table public.sellers add column if not exists telegram_since timestamptz;

-- One-time links from the "Connect Telegram" button. Only a hash of the code is kept, so a database leak links no phone.
create table public.telegram_links (
  code_hash text primary key,
  seller_id uuid not null references public.sellers on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Uses a link once. Returns the shop, or null when the code is wrong, used or older than its 15 minutes.
-- A phone that was linked to another shop moves over, because a chat can only belong to one shop.
create function public.use_telegram_link(p_code_hash text, p_chat bigint)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_seller uuid;
begin
  delete from public.telegram_links where code_hash = p_code_hash and expires_at > now() returning seller_id into v_seller;
  if v_seller is null then
    return null;
  end if;
  update public.sellers set telegram_chat_id = null, telegram_since = null where telegram_chat_id = p_chat and id <> v_seller;
  update public.sellers set telegram_chat_id = p_chat, telegram_since = now() where id = v_seller;
  delete from public.telegram_links where seller_id = v_seller or expires_at <= now();
  return v_seller;
end;
$$;

-- ---------- The alert each shop got ----------

-- So the message can change later: to the factory's address for the winner, to "Already taken" for the others,
-- or to "Cancelled". The chat is kept too, in case the shop links another phone in between.
alter table public.responses add column telegram_chat_id bigint;
alter table public.responses add column telegram_message_id bigint;

-- ---------- What a chat is in the middle of ----------

-- Typing a new price after Accept, or checking stock rows before "Save all". Old states are ignored after 30 minutes.
create table public.telegram_chats (
  chat_id bigint primary key,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- Telegram sends an update again when we answer slowly. True the first time only, so a tap is never handled twice.
create table public.telegram_updates (
  update_id bigint primary key,
  created_at timestamptz not null default now()
);

create function public.first_telegram_update(p_update bigint)
returns boolean language plpgsql set search_path = '' as $$
begin
  insert into public.telegram_updates (update_id) values (p_update) on conflict do nothing;
  if not found then
    return false;
  end if;
  delete from public.telegram_updates where created_at < now() - interval '1 day';
  return true;
end;
$$;

-- ---------- Security: the same rules as the other files ----------

alter table public.telegram_links enable row level security;
alter table public.telegram_chats enable row level security;
alter table public.telegram_updates enable row level security;

revoke all on table public.telegram_links, public.telegram_chats, public.telegram_updates from anon, authenticated;
grant select, insert, update, delete on table public.telegram_links, public.telegram_chats, public.telegram_updates to service_role;

revoke execute on function public.use_telegram_link, public.first_telegram_update from public, anon, authenticated;
grant execute on function public.use_telegram_link, public.first_telegram_update to service_role;

commit;
