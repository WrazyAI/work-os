-- GHL reference records and resumable reference-sync checkpoints.
-- Server-only: the Work OS backend reads/writes these; browser roles never do.
-- RLS is enabled with no policies and PUBLIC privileges are revoked.

create table if not exists work_ghl_reference (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references work_organizations(id) on delete cascade,
  connection_id uuid not null references work_provider_connections(id) on delete cascade,
  kind text not null check (kind in ('contact','location','pipeline')),
  external_id text not null,
  data jsonb not null default '{}'::jsonb,
  fingerprint text not null,
  revision bigint not null default 0,
  observed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (connection_id, kind, external_id)
);
create index if not exists work_ghl_reference_org_kind_idx
  on work_ghl_reference (organization_id, kind);

create table if not exists work_ghl_reference_state (
  connection_id uuid not null references work_provider_connections(id) on delete cascade,
  kind text not null check (kind in ('contact','location','pipeline')),
  cursor_value text,
  state text not null default 'pending' check (state in ('pending','running','complete','failed')),
  scanned integer not null default 0,
  last_synced_at timestamptz,
  failure_reason text,
  updated_at timestamptz not null default now(),
  primary key (connection_id, kind)
);

alter table work_ghl_reference enable row level security;
alter table work_ghl_reference_state enable row level security;

revoke all on table work_ghl_reference from public;
revoke all on table work_ghl_reference_state from public;
