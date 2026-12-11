# Cockpit — bedrijfsdashboard bookingpage.sr

Dagelijks overzicht: Vandaag-scherm, pipeline, outreach, projecten (met GitHub/Vercel-status)
en financiën in SRD + USD met vaste maandinkomsten (MRR).

Ontwerp: `docs/superpowers/specs/` · Bouwplan: `docs/superpowers/plans/`

## Meteen proberen (demo, zonder account)

```bash
npm install
COCKPIT_DEMO=1 npm run dev
```

Open http://localhost:3000 — voorbeelddata, niets wordt opgeslagen.

## Live zetten

1. **Supabase**: maak een (gratis) project op supabase.com. Open de SQL-editor en voer
   `supabase/migrations/0001_init.sql` uit (of `supabase db push` met de CLI).
2. **Auth**: Supabase → Authentication → URL Configuration: zet *Site URL* op je
   Vercel-domein en voeg `https://<jouw-domein>/auth/callback` toe aan *Redirect URLs*.
3. **Vercel**: importeer deze repo, zet de variabelen uit `.env.example`
   (laat `COCKPIT_DEMO` leeg) en deploy.
4. **Tokens (optioneel)**:
   - `GITHUB_TOKEN`: fine-grained token met *read-only* toegang tot je klant-repo's (Contents + Issues + Metadata).
   - `VERCEL_TOKEN`: Vercel → Account Settings → Tokens. Bij een team ook `VERCEL_TEAM_ID`.
5. Log in met je e-mail (magic link). Bij de eerste login wordt je workspace aangemaakt.

## Ontwikkelen

```bash
npx vitest run                     # rekenlogica, data-laag, migratie (PGlite), koppelingen
npx playwright test --trace off    # schermen in demo-modus
npm run build
```

Alle rekenlogica staat in `src/lib/` (pure functies, getest). Data via `src/data/`:
één `Repo`-interface met een Supabase- en een in-memory (demo) implementatie.

## Volgende fases

- **Fase 2**: Chatwoot-inbox (WhatsApp Cloud API + mail), AI-samenvattingen, AI-vraagbalk, dagbriefing.
- **Fase 3**: Instagram/Facebook/TikTok via Chatwoot, campagnecijfers, Cijfers-scherm.
