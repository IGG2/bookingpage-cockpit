# Prospect-intake API (`POST /api/prospect-intake`)

Een geplande Claude-taak levert hiermee dagelijks nieuwe, geverifieerde prospects aan in de Pipeline, onder **Nieuw**.
De route kan **alleen toevoegen**. Hij geeft uitsluitend tellingen terug en leest nooit bestaande contactgegevens terug.

## Beveiligingsontwerp

| Eis | Uitwerking |
|---|---|
| Keten | Claude → `POST https://bookingpage-cockpit.vercel.app/api/prospect-intake` (Vercel, vaste ingang) → Supabase Edge Function `prospect-intake` (zelfde project) → RPC `public.intake_prospects`. Op elke stap reist alleen het beperkte `bpi_`-token mee. |
| Geen databasecredential buiten Supabase | Vercel en Claude hebben geen database- of service-sleutel voor deze route. Alleen de Edge Function, die in Supabase draait, gebruikt de ingebouwde serversleutel (`SUPABASE_SECRET_KEYS.default`, anders legacy `SUPABASE_SERVICE_ROLE_KEY`), en uitsluitend voor `POST {SUPABASE_URL}/rest/v1/rpc/intake_prospects`. Die sleutel komt nooit in een response, log of ander netwerkdoel. |
| Anon en authenticated kunnen de DB-intake niet aanroepen | `intake_prospects` is `SECURITY INVOKER` met `search_path = ''`. `EXECUTE` is ingetrokken voor `public`, `anon` en `authenticated` en alleen verleend aan de bestaande rol `service_role`. Anon krijgt voor deze feature geen tabel- of functierechten. Vastgelegd in `tests/db/migration.test.ts`. |
| Minimale rechten voor service_role | `intake_keys`: alleen `select(id, workspace_id, key_hash, revoked_at)` en `update(last_used_at)` (die laatste is ook nodig voor `FOR UPDATE`); geen insert, geen intrekken, geen andere kolommen. Daarnaast `select, insert` op `contacts`, `insert` op `deals` en `execute` op `normalize_phone`, `website_key` en `website_canonical`. |
| Edge Function zelf | `verify_jwt = false` voor alleen deze functie, omdat het `bpi_`-token geen JWT is. In plaats daarvan doet de functie eigen bearer-authenticatie: vorm van het token, daarna de gehashte DB-controle in de RPC. Verder: alleen POST, `Content-Type: application/json`, ≤ 32 000 bytes, exact `{"prospects":[0–10 objecten], "verslag"?: {…}}` (lege lijst alleen met verslag). Ze voert uitsluitend de vaste RPC uit en geeft vaste, geanonimiseerde antwoorden (`niet_geautoriseerd`, `ongeldig`, `serverfout`, enz.) plus alleen gecontroleerde tellingen. Code: `supabase/functions/prospect-intake/`. |
| Eén sleutel, één werkruimte | Tabel `intake_keys` bewaart per werkruimte hooguit één actieve sleutel, als **SHA-256-hash**. De functie leidt de werkruimte af uit de sleutel. Een `workspace_id` in het verzoek wordt geweigerd (strikt schema, 422). |
| Intrekbaar | `revoked_at` zetten maakt de sleutel direct ongeldig. Een trigger verbiedt heractiveren. |
| Atomaire rotatie | `public.rotate_intake_key(p_workspace, p_prefix, p_hash, p_label)`: `SECURITY INVOKER`, `search_path = ''`, expliciete lidcontrole (`is_member`), hetzelfde werkruimteslot als intake/import, `EXECUTE` alleen voor `authenticated`. Vorige intrekken en nieuwe hash invoegen gebeurt in één transactie: mislukt de insert, dan blijft de werkende sleutel actief. |
| Gelijktijdige intrekking | Na het werkruimteslot controleert de intake de sleutel opnieuw met een row-lock (`FOR UPDATE`). Een intrekking of rotatie die intussen is vastgelegd, eindigt als 401. Een intrekking die nog loopt, wacht tot de lopende intake klaar is. Getest op echte Postgres met `scripts/intake-concurrency-check.sh`. |
| Geen leesroute | De route kent alleen POST (GET geeft 405). De functie geeft alleen `{dag, ontvangen, nieuw, dubbel, limiet, resterend_vandaag}` terug. |
| Sleutelbeheer door leden | `intake_keys`: leden lezen alle kolommen **behalve** `key_hash`, voegen alleen `workspace_id, label, key_prefix, key_hash` in en zetten alleen `revoked_at`. Hulpfuncties `website_key` en `website_canonical` zijn voor niemand direct uitvoerbaar. |
| Strikt contract, ook in de RPC | De RPC weigert onbekende velden (item en `contact`), controleert JSON-types (tekst is een string, `whatsapp` een boolean, `contact` een object), telefoon ≤ 40 tekens en een geldige kalenderdatum. Foutdetails noemen alleen veldnamen uit het contract en vaste foutteksten; onbekende veldnamen en waarden worden nooit teruggekaatst. |
| Importsemantiek | Hetzelfde telefoonnormalisatie (`normalize_phone`), dezelfde advisory-lock als de Excel-import (`import_prospects:<werkruimte>`) en één transactie per verzoek. Een dubbel wordt overgeslagen, nooit overschreven. Bestaande deals en taken blijven onaangeroerd. |
| Daglimiet | Maximaal **10 nieuwe intake-prospects per kalenderdag in America/Paramaribo** per werkruimte. Gelijktijdige verzoeken worden door de lock na elkaar afgehandeld, dus de limiet geldt ook dan. Handmatige invoer en Excel-import tellen niet mee. |


## Request

```
POST https://bookingpage-cockpit.vercel.app/api/prospect-intake
Authorization: Bearer bpi_<43 tekens base64url>
Content-Type: application/json
```

Maximaal 32 000 bytes. De body is altijd de JSON-envelope `{"prospects": [ … ], "verslag": { … }}` met 0–10 items; een kale lijst wordt geweigerd. Onbekende velden worden geweigerd, op elk niveau. Een **lege lijst mag alleen samen met een `verslag`**: zo legt een run met nul geschikte prospects toch vast dat hij gedraaid heeft.

```json
{
  "prospects": [
    {
      "company": "Voorbeeldsalon Fictief",
      "industry": "Kapsalon",
      "location": "Paramaribo-Noord",
      "service_fit": "booking",
      "fit_reason": "Afspraken alleen via DM; geen online agenda of prijslijst gevonden.",
      "source_url": "https://voorbeeld.example/voorbeeldsalon",
      "source_checked_on": "2026-12-11",
      "contact": { "phone": "+597 555-0100", "whatsapp": true, "email": "info@voorbeeld.example", "instagram": "voorbeeldsalon", "website": "https://voorbeeld.example" }
    }
  ]
}
```

| Veld | Regel |
|---|---|
| `company` | verplicht, 2–120 tekens, geen stuurtekens |
| `industry` | optioneel, ≤ 80 |
| `location` | verplicht, 2–200 (wijk/district) |
| `service_fit` | verplicht: `booking`, `bestel`, `reservering`, `webshop` of `website` |
| `fit_reason` | verplicht, 10–500: de waargenomen aanleiding. Wordt bewaard als aanhaakpunt op de prospect. |
| `source_url` | verplicht, absolute `http(s)`-URL met domein, ≤ 2000. Openbare primaire bron. |
| `source_checked_on` | verplicht, `YYYY-MM-DD`, niet in de toekomst en niet ouder dan 30 dagen (Paramaribo-datum). |
| `contact` | object met minstens één van: `phone` (string ≤ 40, moet normaliseren), `email`, `instagram` (naam, geen link, hooguit één `@`), `website` (http(s), ≤ 300). `whatsapp` (boolean) alleen `true` als de bron het nummer als WhatsApp toont. Geen andere velden, geen `null`. |

### Verslag (aanbevolen, verplicht bij een lege lijst)

```json
"verslag": {
  "focus": { "bron": "Instagram-bedrijfsprofielen", "wijk": "Centrum, Zorg en Hoop, Welgelegen", "branche": "Barbershops" },
  "overgeslagen": 6,
  "bronproblemen": [ { "bron": "bedrijvengids.example", "reden": "niet_bereikbaar" } ]
}
```

| Veld | Regel |
|---|---|
| `focus.bron`, `focus.wijk`, `focus.branche` | optioneel, 2–120 tekens, geen stuurtekens: de focus van de dag uit het wisselschema |
| `overgeslagen` | optioneel, geheel getal 0–999: kandidaten die niet aan de eisen voldeden |
| `bronproblemen` | optioneel, max. 10 items `{bron, reden}`; `bron` = domein of naam van de bron (2–120), `reden` = `niet_bereikbaar`, `toegang_geweigerd`, `geen_resultaten`, `verouderd` of `anders` |

Elke geslaagde aanroep (200) wordt als **run** vastgelegd in `intake_runs` (tijd, dag, tellingen, focus, bronproblemen; geen contactgegevens). Cockpit toont de laatste run op Vandaag en de historie in Koppelingen, signaleert bronproblemen en meldt na 09.00 uur (Paramaribo) een uitblijvende run. Leden lezen hun eigen runs; alleen de intake-RPC (service_role) schrijft; anon en service_role lezen niets. De rechten van de `bpi_`-sleutel zijn ongewijzigd: alleen toevoegen, alleen tellingen terug.

Fase (`nieuw`), volgende actie ("Kanaal en aanpak kiezen", vandaag) en werkruimte bepaalt Cockpit zelf.

**Dubbel** betekent een bestaand contact in dezelfde werkruimte met hetzelfde genormaliseerde telefoonnummer, e-mailadres (hoofdletterongevoelig), Instagram-naam, dezelfde **bedrijfssite** of dezelfde bedrijfsnaam (hoofdletterongevoelig). Dat geldt ook binnen één batch.

Bedrijfssite = host in kleine letters zonder `www.` plus het **exacte pad**, zonder query, hash en afsluitende slash. `https://WWW.Salon.example/boeken/?ref=x` en `https://salon.example/boeken` zijn dus dezelfde site, maar `https://social.example/salon.een` en `https://social.example/salon.twee` zijn twee verschillende profielen. De website wordt bewaard met schema en host in kleine letters en het pad exact zoals aangeleverd. TS (`websiteKey`, `canonicalWebsite`) en SQL (`website_key`, `website_canonical`) zijn identiek (paritytest).

## Responses

Alle antwoorden hebben `Cache-Control: no-store` en geven nooit ingestuurde of bestaande waarden terug.

| Status | Body | Wanneer |
|---|---|---|
| 200 | `{"ok":true,"dag":"2026-12-11","ontvangen":3,"nieuw":2,"dubbel":1,"limiet":0,"resterend_vandaag":8}` | verwerkt |
| 401 | `{"ok":false,"fout":"niet_geautoriseerd"}` + `WWW-Authenticate: Bearer` | geen, onbekende of ingetrokken sleutel (ook bij ongeldige body) |
| 415 | `{"ok":false,"fout":"content_type_json_vereist"}` | geen `application/json` |
| 413 | `{"ok":false,"fout":"te_groot"}` | > 32 000 bytes |
| 400 | `{"ok":false,"fout":"ongeldige_json"}` | body is geen JSON |
| 422 | `{"ok":false,"fout":"ongeldig","details":[{"index":1,"veld":"source_url","reden":"…"}]}` | contract geschonden. **De hele batch wordt geweigerd.** |
| 500 | `{"ok":false,"fout":"serverfout"}` | onverwachte fout; later opnieuw proberen is veilig (replay = dubbel) |

`limiet` telt geldige, niet-dubbele prospects die vandaag niet meer pasten. Stuur ze morgen opnieuw.

## Sleutel aanmaken, roteren en intrekken (Cockpit-beheerder)

1. Log in op Cockpit en open **Koppelingen → Prospect-intake (geplande Claude-taak)**.
2. Klik **Sleutel aanmaken**. De volledige sleutel verschijnt **één keer**. Cockpit bewaart alleen de hash en het voorvoegsel (`bpi_xxxxxx`). Zet hem direct in de omgeving van de geplande taak:
   - **Aanbevolen: Network Secret** in een aparte Claude-omgeving, alleen voor deze taak: host `bookingpage-cockpit.vercel.app`, header `Authorization`, prefix `Bearer`, waarde = de sleutel. De netwerkproxy voegt de header zelf toe aan verzoeken naar alleen die host. De sleutel is in de sessie niet leesbaar, en de instructie van de taak bevat geen sleutel en geen variabele.
   - Alternatief: omgevingsvariabele `COCKPIT_PROSPECT_INTAKE_TOKEN`, die de taak alleen in de Authorization-header naar de vaste URL gebruikt. Nadeel: commando's in de sessie kunnen hem lezen.
3. **Roteren:** klik **Nieuwe sleutel (vorige intrekken)** en vervang de Network Secret. Dit gebeurt atomair: de oude sleutel geeft meteen 401, en als het aanmaken mislukt blijft de oude gewoon werken.
4. **Intrekken:** klik **Sleutel intrekken**. Elke volgende aanroep krijgt 401. Ook "laatst gebruikt" is hier te zien.

Noodgeval in SQL (Supabase SQL-editor):

```sql
update public.intake_keys set revoked_at = now() where revoked_at is null;
```

## Deployvolgorde

1. **Migratie** `supabase/migrations/20261211193244_prospect_intake.sql` toepassen. Tot de Edge Function draait, kan er niets via intake binnenkomen: de RPC is alleen voor `service_role`.
2. **Edge Function** in hetzelfde Supabase-project deployen, met alleen deze twee bestanden:
   - `supabase/functions/prospect-intake/index.ts`
   - `supabase/functions/prospect-intake/handler.ts`

   ```bash
   supabase functions deploy prospect-intake --no-verify-jwt --project-ref <project-ref>
   ```

   Je stelt geen secrets in: `SUPABASE_URL` en `SUPABASE_SECRET_KEYS` / `SUPABASE_SERVICE_ROLE_KEY` zijn in Supabase ingebouwd. Controleer daarna in het dashboard dat **Verify JWT** voor deze functie uit staat; die instelling geldt alleen voor deze functie.
3. **Controle zonder sleutel:** `POST https://<project-ref>.supabase.co/functions/v1/prospect-intake` zonder `Authorization` moet `401 {"ok":false,"fout":"niet_geautoriseerd"}` geven.
4. **Vercel** (main) deployen. Er zijn geen nieuwe env-variabelen nodig. `/api/prospect-intake` roept de Edge Function aan op `${NEXT_PUBLIC_SUPABASE_URL}/functions/v1/prospect-intake` en stuurt alleen het `bpi_`-token mee.
5. **Sleutel** aanmaken in Koppelingen en als Network Secret (aanbevolen) in de aparte Claude-omgeving van de taak zetten.
6. **Geplande taak** instellen volgens [claude-schedule-prospecting.md](claude-schedule-prospecting.md).

Terugdraaien zonder datawijziging: trek de sleutel in (Koppelingen), of verwijder de Edge Function. Daarna geeft `/api/prospect-intake` 401 of 500, en de RPC blijft onbereikbaar voor anon en authenticated.
