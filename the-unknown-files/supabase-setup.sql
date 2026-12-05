-- Additive setup for THE UNKNOWN FILES.
-- Does not modify or replace the existing friendship website's schema or policies.
-- Run once in THE UNKNOWN FILES Supabase project's SQL Editor only.

create table if not exists public.unknown_profiles (
  id uuid primary key default gen_random_uuid(),
  subject text not null unique check (subject in ('IMAAD', 'ZARKA')),
  intro text not null default '' check (char_length(intro) <= 1000),
  detail text not null default '' check (char_length(detail) <= 1000),
  image_path text,
  is_published boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.unknown_profiles (subject, intro, detail)
values
  ('IMAAD', 'The one who gathered these fragments and kept them safe.', ''),
  ('ZARKA', 'A person who became family without ever needing to be asked.', '')
on conflict (subject) do nothing;

alter table public.unknown_profiles enable row level security;
revoke all on table public.unknown_profiles from public, anon, authenticated;
grant select on public.unknown_profiles to anon, authenticated;
grant insert, update, delete on public.unknown_profiles to authenticated;
drop policy if exists "Unknown Files profiles are public when published" on public.unknown_profiles;
create policy "Unknown Files profiles are public when published"
on public.unknown_profiles for select to anon, authenticated
using (is_published = true);
drop policy if exists "Unknown Files admin manages profiles" on public.unknown_profiles;
create policy "Unknown Files admin manages profiles"
on public.unknown_profiles for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create table if not exists public.unknown_file_messages (
  id uuid primary key default gen_random_uuid(),
  title text not null unique check (char_length(btrim(title)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 8000),
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_published or char_length(btrim(body)) between 1 and 8000)
);

insert into public.unknown_file_messages (title, sort_order)
values
  ('The First Impression', 1),
  ('Things You Never Noticed', 2),
  ('Why You Became Family', 3),
  ('Words I Kept to Myself', 4),
  ('A Message From Your Brother', 5)
on conflict (title) do nothing;

alter table public.unknown_file_messages enable row level security;
revoke all on table public.unknown_file_messages from public, anon, authenticated;
grant select on public.unknown_file_messages to anon, authenticated;
grant insert, update, delete on public.unknown_file_messages to authenticated;
drop policy if exists "Unknown Files published messages are public" on public.unknown_file_messages;
create policy "Unknown Files published messages are public"
on public.unknown_file_messages for select to anon, authenticated
using (is_published = true);
drop policy if exists "Unknown Files admin manages messages" on public.unknown_file_messages;
create policy "Unknown Files admin manages messages"
on public.unknown_file_messages for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create table if not exists public.unknown_archive_photos (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  collection text not null check (collection in ('imaad', 'zarka')),
  caption text not null check (char_length(btrim(caption)) between 1 and 300),
  taken_at text not null default '' check (char_length(taken_at) <= 80),
  is_hidden boolean not null default false,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.unknown_archive_photos enable row level security;
revoke all on table public.unknown_archive_photos from public, anon, authenticated;
grant select on public.unknown_archive_photos to anon, authenticated;
grant insert, update, delete on public.unknown_archive_photos to authenticated;
drop policy if exists "Unknown Files published photos are public" on public.unknown_archive_photos;
create policy "Unknown Files published photos are public"
on public.unknown_archive_photos for select to anon, authenticated
using (is_published = true);
drop policy if exists "Unknown Files admin manages photos" on public.unknown_archive_photos;
create policy "Unknown Files admin manages photos"
on public.unknown_archive_photos for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create table if not exists public.unknown_audio_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  artist text not null check (char_length(btrim(artist)) between 1 and 180),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/wave')),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 52428800),
  sort_order integer not null default 0,
  is_default boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists unknown_audio_single_default_idx
on public.unknown_audio_tracks (is_default) where is_default = true;
alter table public.unknown_audio_tracks enable row level security;
revoke all on table public.unknown_audio_tracks from public, anon, authenticated;
grant select on public.unknown_audio_tracks to anon, authenticated;
grant insert, update, delete on public.unknown_audio_tracks to authenticated;
drop policy if exists "Unknown Files published audio is public" on public.unknown_audio_tracks;
create policy "Unknown Files published audio is public"
on public.unknown_audio_tracks for select to anon, authenticated
using (is_published = true);
drop policy if exists "Unknown Files admin manages audio" on public.unknown_audio_tracks;
create policy "Unknown Files admin manages audio"
on public.unknown_audio_tracks for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create table if not exists public.unknown_private_timeline (
  id uuid primary key default gen_random_uuid(),
  event_date text not null default '' check (char_length(event_date) <= 120),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  notes text not null check (char_length(btrim(notes)) between 1 and 5000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.unknown_private_timeline enable row level security;
revoke all on table public.unknown_private_timeline from public, anon, authenticated;
grant select, insert, update, delete on public.unknown_private_timeline to authenticated;
drop policy if exists "Unknown Files only admin accesses private timeline" on public.unknown_private_timeline;
create policy "Unknown Files only admin accesses private timeline"
on public.unknown_private_timeline for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create table if not exists public.unknown_interview_responses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null check (
    jsonb_typeof(answers) = 'array'
    and jsonb_array_length(answers) = 24
    and pg_column_size(answers) <= 100000
  ),
  current_question integer not null default 0 check (current_question between 0 and 23),
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz
);

alter table public.unknown_interview_responses enable row level security;
revoke all on table public.unknown_interview_responses from public, anon, authenticated;
grant select, insert, update on public.unknown_interview_responses to authenticated;
create index if not exists unknown_responses_owner_draft_idx
on public.unknown_interview_responses (owner_id, updated_at desc)
where status = 'draft';
create index if not exists unknown_responses_submitted_idx
on public.unknown_interview_responses (submitted_at desc)
where status = 'submitted';
drop policy if exists "Unknown Files response owner can access drafts" on public.unknown_interview_responses;
create policy "Unknown Files response owner can access drafts"
on public.unknown_interview_responses for select to authenticated
using (owner_id = auth.uid() and status = 'draft');
drop policy if exists "Unknown Files admin can read responses" on public.unknown_interview_responses;
create policy "Unknown Files admin can read responses"
on public.unknown_interview_responses for select to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "Unknown Files response owner creates response" on public.unknown_interview_responses;
create policy "Unknown Files response owner creates response"
on public.unknown_interview_responses for insert to authenticated
with check (owner_id = auth.uid() and status in ('draft', 'submitted'));
drop policy if exists "Unknown Files response owner updates draft" on public.unknown_interview_responses;
create policy "Unknown Files response owner updates draft"
on public.unknown_interview_responses for update to authenticated
using (owner_id = auth.uid() and status = 'draft')
with check (owner_id = auth.uid() and status in ('draft', 'submitted'));
drop policy if exists "Unknown Files admin manages responses" on public.unknown_interview_responses;
create policy "Unknown Files admin manages responses"
on public.unknown_interview_responses for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create or replace function public.submit_unknown_interview_response(
  response_id uuid,
  response_answers jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.unknown_interview_responses
  set answers = response_answers,
      status = 'submitted',
      submitted_at = now(),
      updated_at = now()
  where id = response_id
    and owner_id = auth.uid()
    and status = 'draft';
  return found;
end;
$$;
revoke all on function public.submit_unknown_interview_response(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.submit_unknown_interview_response(uuid, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'unknown-files-media',
  'unknown-files-media',
  false,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/wave']
)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Unknown Files public media read" on storage.objects;
create policy "Unknown Files public media read"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'unknown-files-media'
  and (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or exists (
      select 1 from public.unknown_profiles
      where image_path = storage.objects.name and is_published = true
    )
    or exists (
      select 1 from public.unknown_archive_photos
      where storage_path = storage.objects.name and is_published = true
    )
    or exists (
      select 1 from public.unknown_audio_tracks
      where storage_path = storage.objects.name and is_published = true
    )
  )
);
drop policy if exists "Unknown Files admin uploads media" on storage.objects;
create policy "Unknown Files admin uploads media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'unknown-files-media'
  and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
);
drop policy if exists "Unknown Files admin updates media" on storage.objects;
create policy "Unknown Files admin updates media"
on storage.objects for update to authenticated
using (
  bucket_id = 'unknown-files-media'
  and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
)
with check (
  bucket_id = 'unknown-files-media'
  and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
);
drop policy if exists "Unknown Files admin deletes media" on storage.objects;
create policy "Unknown Files admin deletes media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'unknown-files-media'
  and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
);
