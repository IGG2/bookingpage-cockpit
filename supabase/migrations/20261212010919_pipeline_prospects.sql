-- Pipeline-dashboard (2/2): eenmalige herindeling en daarna pas de fase-trigger, zodat de herindeling de
-- bestaande stage_changed_at niet overschrijft.

-- 1. Bestaande, nog niet benaderde prospects (Excel/handmatig) → Prospects. Claude-intake blijft Nieuw.
--    Hun ingang (created_at) blijft exact: ze stonden sinds aanmaken in de wachtrij.
update deals d
   set stage = 'prospect'
  from contacts c
 where c.id = d.contact_id and d.stage = 'nieuw' and c.origin is distinct from 'intake';

-- 2. Vanaf nu: een faseovergang zet de exacte ingangsdatum. Een deal die direct in een latere fase wordt
--    aangemaakt (bv. Excel-status "benaderd"), heeft een onbekende echte ingangsdatum → benadering.
create function public.set_deal_stage_changed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.stage_since_estimated := new.stage::text not in ('nieuw', 'prospect');
  elsif new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    new.stage_since_estimated := false;
  end if;
  return new;
end;
$$;
create trigger deals_stage_changed_at before insert or update on deals
  for each row execute function public.set_deal_stage_changed_at();
revoke execute on function public.set_deal_stage_changed_at() from public, anon, authenticated;
