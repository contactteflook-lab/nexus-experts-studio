begin;

create schema if not exists extensions;
create extension if not exists vector with schema extensions;
set local search_path = public, extensions;

create table public.experts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 70),
  description text not null default '' check (char_length(description) <= 240),
  instructions text not null check (char_length(instructions) between 1 and 6000),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  kind text not null check (kind in ('note', 'pdf', 'docx', 'txt', 'image')),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table public.document_experts (
  document_id uuid not null,
  expert_id uuid not null,
  user_id uuid not null references auth.users on delete cascade,
  primary key (document_id, expert_id),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete cascade,
  foreign key (expert_id, user_id) references public.experts (id, user_id) on delete cascade
);
create table public.knowledge_chunks (
  document_id uuid not null,
  user_id uuid not null references auth.users on delete cascade,
  position integer not null check (position >= 0),
  content text not null check (char_length(content) between 1 and 1600),
  embedding extensions.halfvec(768) not null,
  primary key (document_id, position),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete cascade
);
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  expert_id uuid not null,
  title text not null check (char_length(title) between 1 and 90),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (expert_id, user_id) references public.experts (id, user_id) on delete cascade
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  chat_id uuid not null,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 24000),
  image_text text check (char_length(image_text) <= 6000),
  format text not null default 'text' check (format in ('text', 'mindmap', 'table', 'graph', 'examples')),
  payload jsonb,
  sources text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (id, user_id, role),
  foreign key (chat_id, user_id) references public.chats (id, user_id) on delete cascade
);
create table public.evaluations (
  message_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  message_role text generated always as ('assistant'::text) stored,
  rating text not null check (rating in ('true', 'false', 'ignore', 'remarque')),
  note text,
  updated_at timestamptz not null default now(),
  check ((rating = 'remarque' and note is not null and char_length(btrim(note)) between 1 and 1500)
      or (rating <> 'remarque' and note is null)),
  foreign key (message_id, user_id, message_role) references public.messages (id, user_id, role) on delete cascade
);
create table public.ai_usage (
  user_id uuid primary key references auth.users on delete cascade,
  day date not null,
  calls integer not null
);

create index experts_owner on public.experts (user_id, created_at);
create index documents_owner on public.documents (user_id, created_at);
create index document_experts_expert on public.document_experts (expert_id, document_id);
create index chunks_owner on public.knowledge_chunks (user_id);
create index chats_owner_expert on public.chats (user_id, expert_id, created_at);
create index messages_chat on public.messages (chat_id, seq);
create index messages_owner on public.messages (user_id);
create index evaluations_recent on public.evaluations (user_id, updated_at desc);

alter table public.experts enable row level security;
alter table public.documents enable row level security;
alter table public.document_experts enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.evaluations enable row level security;
alter table public.ai_usage enable row level security;

revoke all on public.experts, public.documents, public.document_experts, public.knowledge_chunks,
  public.chats, public.messages, public.evaluations, public.ai_usage from anon, authenticated;
grant select, insert, update, delete on public.experts to authenticated;
grant select, delete on public.documents, public.chats to authenticated;
grant select on public.document_experts, public.knowledge_chunks, public.messages to authenticated;
grant select, insert, update on public.evaluations to authenticated;
grant usage on schema extensions to authenticated, service_role;
grant select, insert, update, delete on public.experts, public.documents, public.document_experts,
  public.knowledge_chunks, public.chats, public.messages, public.evaluations, public.ai_usage to service_role;
grant usage on sequence public.messages_seq_seq to service_role;

create policy experts_owner on public.experts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy documents_read on public.documents for select to authenticated using (user_id = (select auth.uid()));
create policy documents_delete on public.documents for delete to authenticated using (user_id = (select auth.uid()));
create policy document_experts_read on public.document_experts for select to authenticated using (user_id = (select auth.uid()));
create policy chunks_read on public.knowledge_chunks for select to authenticated using (user_id = (select auth.uid()));
create policy chats_read on public.chats for select to authenticated using (user_id = (select auth.uid()));
create policy chats_delete on public.chats for delete to authenticated using (user_id = (select auth.uid()));
create policy messages_read on public.messages for select to authenticated using (user_id = (select auth.uid()));
create policy evaluations_owner on public.evaluations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.match_knowledge_chunks(p_expert uuid, p_query extensions.halfvec(768), p_limit integer default 6)
returns table (document_id uuid, title text, content text, similarity double precision)
language sql stable set search_path = public, extensions as $$
  select d.id, d.title, k.content, 1 - (k.embedding <=> p_query)
  from public.document_experts de
  join public.documents d on d.id = de.document_id
  join public.knowledge_chunks k on k.document_id = d.id
  where de.expert_id = p_expert and de.user_id = (select auth.uid())
    and 1 - (k.embedding <=> p_query) >= 0.35
  order by k.embedding <=> p_query
  limit least(greatest(coalesce(p_limit, 6), 1), 12);
$$;

create function public.recent_expert_feedback(p_expert uuid)
returns table (rating text, note text, answer text, question text)
language sql stable set search_path = public as $$
  select e.rating, e.note, left(m.content, 900), left(q.content, 600)
  from public.evaluations e
  join public.messages m on m.id = e.message_id
  join public.chats c on c.id = m.chat_id
  left join lateral (
    select u.content from public.messages u
    where u.chat_id = m.chat_id and u.role = 'user' and u.seq < m.seq
    order by u.seq desc limit 1
  ) q on true
  where e.user_id = (select auth.uid()) and c.expert_id = p_expert
    and e.rating in ('false', 'remarque')
  order by e.updated_at desc limit 8;
$$;

-- The service role calls these write functions after verifying the current user.
create function public.set_document_experts(p_user uuid, p_document uuid, p_experts uuid[])
returns void language plpgsql set search_path = public as $$
begin
  if cardinality(p_experts) is null or cardinality(p_experts) not between 1 and 40
    or not exists (select 1 from public.documents where id = p_document and user_id = p_user for update)
    or exists (
      select 1 from unnest(p_experts) as selected(id)
      where not exists (select 1 from public.experts e where e.id = selected.id and e.user_id = p_user)
    ) then
    raise exception 'Invalid document or expert assignment' using errcode = '22023';
  end if;
  delete from public.document_experts where document_id = p_document;
  insert into public.document_experts (document_id, expert_id, user_id)
  select distinct p_document, id, p_user from unnest(p_experts) as selected(id);
end;
$$;

create function public.ingest_document(p_user uuid, p_title text, p_kind text, p_experts uuid[], p_chunks jsonb)
returns uuid language plpgsql set search_path = public, extensions as $$
declare new_document uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 1));
  if (select count(*) from public.documents where user_id = p_user) >= 100
    or (select count(*) from public.knowledge_chunks where user_id = p_user) + jsonb_array_length(p_chunks) > 2500 then
    raise exception 'Knowledge capacity reached' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_chunks) not between 1 and 240 then
    raise exception 'Invalid number of chunks' using errcode = '22023';
  end if;
  insert into public.documents (user_id, title, kind) values (p_user, p_title, p_kind)
    returning id into new_document;
  perform public.set_document_experts(p_user, new_document, p_experts);
  insert into public.knowledge_chunks (document_id, user_id, position, content, embedding)
  select new_document, p_user, (ordinal - 1)::int, chunk->>'content', (chunk->>'embedding')::halfvec(768)
  from jsonb_array_elements(p_chunks) with ordinality as entry(chunk, ordinal);
  return new_document;
end;
$$;

create function public.take_ai_call(p_user uuid)
returns boolean language sql set search_path = public as $$
  with consumed as (
    insert into public.ai_usage as usage (user_id, day, calls)
    values (p_user, (now() at time zone 'UTC')::date, 1)
    on conflict (user_id) do update
      set day = excluded.day, calls = case when usage.day = excluded.day then usage.calls + 1 else 1 end
      where usage.day <> excluded.day or usage.calls < 60
    returning 1
  )
  select exists (select 1 from consumed);
$$;

create function public.save_turn(p_user uuid, p_expert uuid, p_chat uuid, p_expected_seq bigint,
  p_question text, p_image_text text, p_format text, p_answer text, p_payload jsonb, p_sources text[])
returns setof public.messages language plpgsql set search_path = public as $$
declare current_chat uuid := p_chat;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 2));
  if (select count(*) from public.messages where user_id = p_user) >= 1000 then
    raise exception 'Conversation capacity reached' using errcode = 'P0001';
  end if;
  if current_chat is null then
    insert into public.chats (user_id, expert_id, title)
    values (p_user, p_expert, left(p_question, 90)) returning id into current_chat;
  elsif not exists (
    select 1 from public.chats where id = current_chat and user_id = p_user and expert_id = p_expert for update
  ) or (select max(seq) from public.messages where chat_id = current_chat) is distinct from p_expected_seq then
    raise exception 'Chat changed during generation' using errcode = '40001';
  end if;
  return query insert into public.messages (chat_id, user_id, role, content, image_text, format, payload, sources)
    values
      (current_chat, p_user, 'user', p_question, p_image_text, 'text', null, '{}'),
      (current_chat, p_user, 'assistant', p_answer, null, p_format, p_payload, p_sources)
    returning *;
end;
$$;

revoke execute on function public.match_knowledge_chunks(uuid, extensions.halfvec, integer),
  public.recent_expert_feedback(uuid) from public, anon;
grant execute on function public.match_knowledge_chunks(uuid, extensions.halfvec, integer),
  public.recent_expert_feedback(uuid) to authenticated;
revoke execute on function public.set_document_experts(uuid, uuid, uuid[]),
  public.ingest_document(uuid, text, text, uuid[], jsonb), public.take_ai_call(uuid),
  public.save_turn(uuid, uuid, uuid, bigint, text, text, text, text, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.set_document_experts(uuid, uuid, uuid[]),
  public.ingest_document(uuid, text, text, uuid[], jsonb), public.take_ai_call(uuid),
  public.save_turn(uuid, uuid, uuid, bigint, text, text, text, text, jsonb, text[]) to service_role;

commit;
