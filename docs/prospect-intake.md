# Prospect-intake API (`POST /api/prospect-intake`)

Een geplande Claude-taak levert hiermee dagelijks nieuwe, geverifieerde prospects aan in de Pipeline, onder **Nieuw**.
De route kan **alleen toevoegen**. Hij geeft uitsluitend tellingen terug en leest nooit bestaande contactgegevens terug.

## Beveiligingsontwerp

| Eis | Uitwerking |
|---|---|
| Geen service-role, geen algemene rechten | De route gebruikt de publieke anon-key. Die mag alleen de functie `public.intake_prospects(p_token, p_items)` uitvoeren. Anon heeft geen enkel tabelrecht. |
| Eén sleutel, één werkruimte | Tabel `intake_keys` bewaart per werkruimte hooguit één actieve sleutel, als **SHA-256-hash**. De functie leidt de werkruimte af uit de sleutel. Een `workspace_id` in het verzoek wordt geweigerd (strikt schema, 422). |
| Intrekbaar | `revoked_at` zetten maakt de sleutel direct ongeldig. Een trigger verbiedt heractiveren. Een nieuwe sleutel aanmaken trekt de vorige in. |
| Geen leesroute | De route kent alleen POST (GET geeft 405). De functie geeft alleen `{dag, ontvangen, nieuw, dubbel, limiet, resterend_vandaag}` terug. |
| Scherpe GRANTs | `intake_prospects`: `SECURITY DEFINER`, `search_path = ''`, alleen `EXECUTE` voor `anon` (ingetrokken voor `public` en `authenticated`). `intake_keys`: leden lezen alle kolommen **behalve** `key_hash`, maken sleutels aan en zetten alleen `revoked_at`. |
| Importsemantiek | Hetzelfde telefoonnormalisatie (`normalize_phone`), dezelfde advisory-lock als de Excel-import (`import_prospects:<werkruimte>`) en één transactie per verzoek. Een dubbel wordt overgeslagen, nooit overschreven. Bestaande deals en taken blijven onaangeroerd. |
| Daglimiet | Maximaal **10 nieuwe intake-prospects per kalenderdag in America/Paramaribo** per werkruimte. Gelijktijdige verzoeken worden door de lock na elkaar afgehandeld, dus de limiet geldt ook dan. Handmatige invoer en Excel-import tellen niet mee. |

> Supabase Security Advisor meldt mogelijk dat `anon` een `SECURITY DEFINER`-functie mag uitvoeren. Dat is hier bewust zo:
> zonder geldige sleutel faalt de functie meteen met `28000`, en ze valideert alle invoer zelf opnieuw.

## Request

```
POST https://bookingpage-cockpit.vercel.app/api/prospect-intake
Authorization: Bearer bpi_<43 tekens base64url>
Content-Type: application/json
```

Maximaal 32 000 bytes, 1–10 prospects per verzoek. Onbekende velden worden geweigerd.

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
| `contact` | minstens één van: `phone` (moet normaliseren), `email`, `instagram` (naam, geen link), `website` (http(s)). `whatsapp: true` alleen als de bron het nummer als WhatsApp toont. |

Fase (`nieuw`), volgende actie ("Kanaal en aanpak kiezen", vandaag) en werkruimte bepaalt Cockpit zelf.

**Dubbel** betekent een bestaand contact in dezelfde werkruimte met hetzelfde genormaliseerde telefoonnummer, e-mailadres (hoofdletterongevoelig), Instagram-naam, websitedomein of dezelfde bedrijfsnaam (hoofdletterongevoelig). Dat geldt ook binnen één batch.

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
2. Klik **Sleutel aanmaken**. De volledige sleutel verschijnt **één keer**. Kopieer hem direct naar de geheime variabele `COCKPIT_PROSPECT_INTAKE_TOKEN` van de omgeving waarin de geplande taak draait. Cockpit bewaart alleen de hash en het voorvoegsel (`bpi_xxxxxx`).
3. **Roteren:** klik **Nieuwe sleutel (vorige intrekken)** en vervang de variabele. De oude sleutel geeft meteen 401.
4. **Intrekken:** klik **Sleutel intrekken**. Elke volgende aanroep krijgt 401. Ook "laatst gebruikt" is hier te zien.

Noodgeval in SQL (Supabase SQL-editor):

```sql
update public.intake_keys set revoked_at = now() where revoked_at is null;
```

## Activeren

1. Pas migratie `supabase/migrations/20261212120000_prospect_intake.sql` toe.
2. Deploy main naar Vercel. Er zijn geen nieuwe env-variabelen nodig: de route gebruikt de bestaande `NEXT_PUBLIC_SUPABASE_URL` en `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Maak de sleutel aan zoals hierboven.
4. Stel de geplande taak in volgens [claude-schedule-prospecting.md](claude-schedule-prospecting.md).
