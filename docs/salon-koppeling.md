# Salons in Uitvoering

De eerste koppeling bedient één expliciet gekozen bookingproject per omgevingsconfiguratie. Zonder configuratie blijft het scherm gesloten. Het formulier verstuurt geen berichten, maakt geen facturen en boekt geen betalingen. De salon blijft de bron voor planning en klantgegevens.

## Configuratie

Stel de volgende variabelen serverzijdig per omgeving in. Houd test en productie gescheiden.

| Variabele | Waarde |
| --- | --- |
| SALON_STAGE | staging of production, gelijk aan de doelomgeving |
| SALON_ORIGIN | Vast HTTPS-adres van de salon, zonder pad of afsluitende slash |
| SALON_WORKSPACE | ID van de werkruimte |
| SALON_OPERATOR_ID | Toegestane ingelogde Supabase-gebruiker |
| SALON_PROJECT | ID van een bookingproject met deal en klant |
| SALON_TENANT | Saloncode van dat project |
| SALON_BRIDGE_SECRET | Unieke willekeurige sleutel van minimaal 32 bytes, uitsluitend op beide servers |
| SALON_PREVIEW_ACCESS | Optionele Vercel-toegang voor serviceverkeer naar de afgeschermde testomgeving |

Gebruik uitsluitend de individuele scope en de omgevingssleutel die bij de doelserver horen. De productieroute vereist VERCEL_ENV=production. Een lokale demo mag uitsluitend met werkruimte demo, project pilot, testdata, COCKPIT_DEMO=1 en localhost of 127.0.0.1 op poort 3200 verbinden. Een gehoste demo krijgt geen toegang.

## Gegevens en gedrag

De server controleert de ingelogde gebruiker en de relaties project, deal en contact. De actuele klantprijslijst is leidend, met het algemene prijsboek als terugval. De server berekent pakketrechten opnieuw. De browser mag het doeladres en het aantal inbegrepen agenda’s niet opgeven.

POST /api/cockpit gebruikt JSON met stage, workspace, project, tenant, at in milliseconden, nonce als UUID en action read of update. De header x-salon-signature bevat de hexadecimale HMAC-SHA256 van de exacte UTF-8-body. Update stuurt tevens version, plan, calendars, income, reminders en accepting. De ontvanger valideert de tijd binnen 60 seconden en accepteert de nonce eenmaal. Een versieconflict of meer actieve agenda’s dan toegestaan geeft HTTP 409. Lees dan de actuele staat opnieuw. De weergave accepteert uitsluitend de afgesproken statusvelden en maandtotalen.

## Acceptatie en herstel

Controleer eerst in de geïsoleerde testomgeving de login, geblokkeerde verkeerde rollen en de koude start. Test vervolgens read, dubbele nonce, tariefwijziging, pakket onder het aantal actieve agenda’s, pauzeren en hervatten. Controleer dat de klantpagina en de beschikbaarheids-API overeenkomen. Controleer de bestaande project-, offerte- en prijsstromen.

Bij storingen de koppeling aan beide kanten uitschakelen en de laatst goedgekeurde build herstellen. Een codeherstel draait reeds opgeslagen pakketwijzigingen niet terug. Controleer de actuele salonstaat, herstel de laatst geaccordeerde rechten met een nieuwe versie en test de toegang opnieuw. De Cockpit-database heeft voor deze wijziging geen migratie nodig.
