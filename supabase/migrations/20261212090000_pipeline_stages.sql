-- Pipeline-dashboard (1/2): nieuwe fases, boekingssysteem-segment, aanbetalingen per deal en "dagen in fase".
-- Enumwaarden worden pas na commit bruikbaar; de herindeling en de fase-trigger staan daarom in 20261212090100.

alter type deal_stage add value if not exists 'prospect' before 'benaderd';
alter type deal_stage add value if not exists 'demo' after 'gesprek';

alter table contacts
  add column booking_system text check (booking_system in ('geen', 'heeft')),
  add column booking_system_name text check (char_length(booking_system_name) <= 60);

-- Betaling bij een deal: alleen een deal uit dezelfde werkruimte (samengestelde FK, naast RLS).
alter table deals add constraint deals_id_workspace_key unique (id, workspace_id);
alter table payments add column deal_id uuid;
alter table payments add constraint payments_deal_same_workspace
  foreign key (deal_id, workspace_id) references deals (id, workspace_id) on delete set null (deal_id);
create index payments_deal_idx on payments (deal_id) where deal_id is not null;

-- Sinds wanneer staat de deal in deze fase. Voor bestaande deals is dat vaak onbekend: dan is het een
-- benadering (created_at / won_at) en staat stage_since_estimated aan; de UI toont dat als "≈".
alter table deals
  add column stage_changed_at timestamptz not null default now(),
  add column stage_since_estimated boolean not null default false;
update deals set
  stage_changed_at = case when stage = 'gewonnen' and won_at is not null then won_at else created_at end,
  -- Exact: nooit van fase gewisseld (nieuw) of gewonnen met bekend moment. Al het andere is een benadering.
  stage_since_estimated = not (stage = 'nieuw' or (stage = 'gewonnen' and won_at is not null));
