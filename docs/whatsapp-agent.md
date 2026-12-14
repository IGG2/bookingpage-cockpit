# WhatsApp-opvolgagent

De agent staat onder **Outreach → AI-opvolgagent**. Pipeline-deals in Gesprek, Demo en Offerte gelden als warm. De rest van de open deals geldt als koud. Per bedrijfsnummer leg je toestemming voor WhatsApp-opvolging vast en kies je de eerste opvolgdatum. Een concept kun je voor verzending nalezen of personaliseren met de bestaande OpenAI-koppeling.

## Automatisch verzenden via Meta

1. Koppel in Meta een WhatsApp Business-nummer en configureer in Vercel de productievariabelen uit `.env.example`. Gebruik het Meta-phone-number-ID en een server-side token met WhatsApp-berichtrechten. Gebruik het app secret om callbacks te verifiëren.
2. Configureer als callback `https://bookingpage-cockpit.vercel.app/api/whatsapp/webhook`, maak een verify token, vul dat ook in Vercel in en abonneer de app op het veld `messages` van de WhatsApp Business Account. Verifieer een bezorgstatus en reactie met een eigen testnummer.
3. Maak twee Nederlandse marketingtemplates in Meta met elk één positionele bodyvariabele voor de bedrijfsnaam. Gebruik een vaste afmeldinstructie. Vul alleen de technische namen van de goedgekeurde templates in Vercel in. De automatische route verbruikt deze goedgekeurde tekst. De AI-knop maakt een los concept dat de gebruiker kan aanpassen.
4. Stel voor deze werkruimte een willekeurige sleutel van 32 bytes in als hex (`CRON_SECRET`) en bewaar in `private.outreach_keys` uitsluitend de SHA-256-hash van de hextekst. De scheduler gebruikt deze sleutel voor de route en de werkruimtegebonden databasefuncties. Neem contact op met de beheerder bij het roteren.
5. Publiceer de productieomgeving na de configuratiewijzigingen en zet automatische verzending aan in Cockpit.

## Opvolgregels

Vercel draait de controle dagelijks om 12.00 UTC. De agent verwerkt per werkruimte maximaal tien contacten per kalenderdag in Suriname. Er gelden maximaal twee door Meta aangenomen berichten voor warme contacten, met minimaal drie dagen tussen uitgaande contactmomenten. Voor koude contacten is het maximum één agentbericht en minimaal zeven dagen sinds het laatste uitgaande contactmoment. Bij wijziging van het nummer, een antwoord, een afmelding, een gesloten deal of een pauze stopt de automatische reeks. Log handmatige berichten in Outreach zodat de agent de verzenddatum meeneemt.

Een time-out kan betekenen dat Meta het bericht al heeft aangenomen. Zo'n claim blijft zichtbaar in het log en vraagt handmatige controle. Automatisch verzenden gebruikt de geregistreerde toestemming en de verzendlimieten uit de database.
