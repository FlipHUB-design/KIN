-- Many Hands 0011: partners (care homes, retirement villages, nurseries...)
-- A partner offers Many Hands to its families under its own branding.
-- Partners never see inside a family's circle: their dashboard shows counts only,
-- worked out on the server. They can post updates that linked families see.

create table organisations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) <= 120),
  sector text not null default 'other' check (sector in ('care_home','retirement','nursery','school','gp','other')),
  brand jsonb not null default '{}',          -- colours, logo initials, tagline
  model text not null default 'resell' check (model in ('resell','licence')),
  revenue_share numeric(5,2) not null default 25,   -- % of family subscriptions paid to the partner (resell)
  licence_pence integer,                       -- per family per month (licence)
  setup_fee_pence integer,
  demo_sample jsonb,                           -- demo partners only: made-up families and activity
  created_at timestamptz not null default now()
);
alter table organisations enable row level security;

create table org_members (
  org_id uuid not null references organisations on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  role text not null default 'staff' check (role in ('admin','staff')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on org_members (user_id);
alter table org_members enable row level security;

alter table care_circles add column org_id uuid references organisations on delete set null;
alter table care_circles add column org_ref text check (length(org_ref) <= 60);   -- e.g. "Flat 12", "Rainbow room"
create index on care_circles (org_id);

create table org_announcements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations on delete cascade,
  kind text not null default 'news' check (kind in ('news','event','closure')),
  title text not null check (length(title) between 1 and 120),
  body text check (length(body) <= 1000),
  event_date date,
  event_time time,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index on org_announcements (org_id, created_at desc);
alter table org_announcements enable row level security;

create or replace function is_org_member(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from org_members where org_id = o and user_id = auth.uid())
$$;
-- Is the viewer in a family linked to this partner?
create or replace function in_org_family(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from care_circles c join memberships m on m.circle_id = c.id
    where c.org_id = o and m.user_id = auth.uid() and m.status = 'active'
  )
$$;

create policy "partner staff and linked families see the partner" on organisations
  for select using (is_org_member(id) or in_org_family(id));
create policy "partner staff see their team" on org_members
  for select using (user_id = auth.uid() or is_org_member(org_id));
create policy "partner staff and linked families read updates" on org_announcements
  for select using (is_org_member(org_id) or in_org_family(org_id));
create policy "partner staff post updates" on org_announcements
  for insert with check (is_org_member(org_id) and created_by = auth.uid());
create policy "partner staff remove updates" on org_announcements
  for delete using (is_org_member(org_id));
-- Linking a family to a partner (org_id) is done on the server when a family joins through
-- the partner's link; partner staff get no access to care_circles from these rules.

-- Families can leave a partner (set it to nothing) but only the server can link them to one,
-- so nobody can attach themselves to a partner they weren't invited by.
create or replace function guard_circle_org() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and new.org_id is not null
     and (tg_op = 'INSERT' or new.org_id is distinct from old.org_id) then
    raise exception 'Families are linked to a partner through the partner''s invitation';
  end if;
  return new;
end $$;
create trigger care_circles_org_guard before insert or update of org_id on care_circles
  for each row execute function guard_circle_org();
