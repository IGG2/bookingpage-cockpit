"""Maakt fictieve Excel-fixtures in dezelfde opmaak als de echte prospectlijst.

Alle namen en nummers zijn verzonnen; nummers gebruiken het niet-uitgegeven 555-patroon.
Gebruik: python3 tests/fixtures/make_prospect_fixtures.py
"""
from datetime import datetime
from pathlib import Path

from openpyxl import Workbook

HEADER = ["ID", "Status", "Actiesignaal", "Prospect", "Prioriteit", "Branche", "WhatsApp", "Detailfase",
          "Laatste status / bewijs", "Volgende actie", "Opvolgen op", "Datum bewijs", "Dagen stil",
          "Benaderd (controle)", "Interesse", "WhatsApp gecontroleerd", "Locatie", "Social media",
          "Contactvoorkeur", "Opmerking", "Bron", "Sorteer", "Online aanwezigheid", "Beste dienst", "Fit",
          "Aanhaakpunt / pitch-hoek", "Bronlink", "Dubbelcheck"]


def row(id_, status, name, prio, branche, phone, fase, bewijs, actie, datum, dienst=None, pitch=None, locatie=None):
    r = dict.fromkeys(HEADER)
    r.update({"ID": id_, "Status": status, "Prospect": name, "Prioriteit": prio, "Branche": branche, "WhatsApp": phone,
              "Detailfase": fase, "Laatste status / bewijs": bewijs, "Volgende actie": actie, "Opvolgen op": datum,
              "Beste dienst": dienst, "Aanhaakpunt / pitch-hoek": pitch, "Locatie": locatie,
              "Actiesignaal": "Op schema", "Dagen stil": 3, "Sorteer": 1})
    return [r[h] for h in HEADER]


BASE = [
    row("FX001", "Benaderd", "Studio Aurora Nails", "A", "Nagels", "+597 555 0101", "2. Demo geleverd, feedback",
        "Demo bekeken, vraagt naar prijs.", "Feedback op demo vragen", datetime(2026, 12, 9), "Bookingpage",
        "Plaatst dagelijks nail art; boekt nu via DM.", "Fictiefweg 1"),
    row("FX002", "Nog te benaderen", "Kapsalon Morgenrood", "B", "Haar", "+597 5550102", "8. Nog niet benaderd",
        "Gevonden via zoekopdracht.", "Eerste bericht sturen", None),
    row("FX003", "Nog te benaderen", "Barbershop De Kam", "C", "Barber", "555-0103", "8. Nog niet benaderd",
        "Gevonden via zoekopdracht.", "Eerste bericht sturen", datetime(2026, 12, 15), "Webshop"),
    row("FX004", "Afgewezen", "Spa Zonnehoek", "X", "Spa & wellness", "+597 555 0104", "11. Afgewezen",
        "Geen interesse.", "Niet meer benaderen", None),
    row("FX005", "Benaderd", "Wimperstudio Lila", "B", "Wimpers", "+597 555 0105", "6. Gepitcht, geen reactie",
        "Pitch verstuurd.", "Herinnering sturen", datetime(2026, 12, 11), "Bookingpage + basis website"),
    # Ongeldig
    row("FX006", "Nog te benaderen", "Nagelbar Zonder Nummer", "B", "Nagels", None, None, None, "Nummer zoeken", None),
    row("FX007", "Nog te benaderen", "Salon Kort Nummer", "C", "Haar", "+597 123", None, None, "Eerste bericht sturen", None),
    row("FX008", "Misschien", "Beauty Twijfel", "B", "Beauty salon", "+597 555 0108", None, None, "Eerste bericht sturen", None),
    row("FX009", "Nog te benaderen", "Aurora Tweede Vestiging", "B", "Nagels", "597 555 0101", None, None, "Eerste bericht sturen", None),
    row("FX010", "Nog te benaderen", None, "B", "Haar", "+597 555 0110", None, None, "Eerste bericht sturen", None),
]

UPDATE = [
    # FX001 staat in de bron nog op een oude status/datum: Cockpit moet zijn eigen opvolging houden.
    row("FX001", "Nog te benaderen", "Studio Aurora Nails", "C", "Nagels", "555 0101", "8. Nog niet benaderd",
        "Oude regel.", "Eerste bericht sturen", datetime(2026, 12, 1), "Bookingpage", "Nieuw aanhaakpunt."),
    BASE[1], BASE[2], BASE[3],
    # FX005 heeft een nieuw nummer: herkend op ID
    row("FX005", "Benaderd", "Wimperstudio Lila", "B", "Wimpers", "+597 555 0155", "6. Gepitcht, geen reactie",
        "Pitch verstuurd.", "Herinnering sturen", datetime(2026, 12, 11)),
    row("FX011", "Nog te benaderen", "Make-up Atelier Noor", "B", "Make-up", "+597 555 0111", "8. Nog niet benaderd",
        "Nieuw gevonden.", "Eerste bericht sturen", datetime(2026, 12, 12), "Bookingpage"),
    row("FX012", "Nog te benaderen", "Nagelstudio Kolibrie", "A", "Nagels", "+597 555 0112", "8. Nog niet benaderd",
        "Nieuw gevonden.", "Eerste bericht sturen", None),
]


SALON_HEADER = ["#", "Salon", "Plaats", "Wijk / adres", "Type", "Systeem", "Bewijs", "Fresha-rating", "Reviews",
                "Link / bron", "Aanname medewerkers (pas aan)", "Abonnement p/m USD (schatting)",
                "Nieuwe-klant fee p/m USD (schatting)", "Totaal p/m USD (schatting)", "Totaal p/m SRD (schatting)",
                "Pitch-hoek", "Opmerking"]
# Fictieve salons met een boekingssysteem; links op .example. Rij 3 en 4 bestaan al in de prospectlijst.
SALONS = [
    [1, "Glanslab Fictief", "Paramaribo", "Fictiefstraat 1", "Nagels", "Fresha", "Bewezen (eigen Fresha-profiel)", 4.8, 12,
     "https://www.fresha.example/a/glanslab-fictief", 2, 29.9, 6, 35.9, 1362.05, "Overstap-kans (weinig Fresha-reviews)", None],
    [2, "Grote Salon Fictief", "Paramaribo", "Voorbeeldlaan 9", "Haar/beauty", "Fresha", "Bewezen (eigen Fresha-profiel)", 4.9, 640,
     "https://www.fresha.example/a/grote-salon-fictief", 5, 74.75, 18, 92.75, 3518.94, "Upsell website/merk (niet overstappen)",
     "Grootste fictieve account"],
    [3, "Barbershop De Kam (2e profiel)", "Wanica", "Onbekend", "Barber", "Setmore", "Bewezen (eigen contact)", None, None,
     "(WhatsApp auto-antwoord met Setmore-link)", 1, 0, 0, 0, 0, "Overstap-gesprek", "Staat al in prospectlijst (FX003)"],
    [4, "Kapsalon Morgenrood", "Paramaribo", "Proefweg 4", "Haar", "Goldie", "Waarschijnlijk (gidslink)", None, None,
     "https://gids.example/plaatsen/kapsalon-morgenrood/", 1, 19.99, 0, 19.99, 758.42, "Overstap-gesprek", None],
    [5, "Onbekend Boekhuis", "Paramaribo?", "Onbekend", "Onbekend", "Onbekend (eigen boekingspagina)", "Gemeld, niet gecontroleerd",
     None, None, "(eigen WhatsApp-gesprek)", None, None, None, None, None, "Overstap-gesprek", "Zei zelf al een boekingspagina te hebben"],
    # Ongeldig
    [6, "Salon Zonder Systeem", "Paramaribo", None, "Beauty", None, None, None, None, None, None, None, None, None, None, None, None],
    [7, "Glanslab Fictief", "Paramaribo", None, "Nagels", "Fresha", None, None, None, None, None, None, None, None, None, None, None],
]


def salons_only(path):
    wb = Workbook()
    ws = wb.active
    ws.title = "Salons met boekingssysteem"
    ws.append(SALON_HEADER)
    for r in SALONS:
        ws.append(r)
    wb.save(path)


def workbook(rows, path):
    wb = Workbook()
    dash = wb.active
    dash.title = "Dashboard"
    dash["B2"] = "Fictief prospect dashboard"
    ws = wb.create_sheet("Prospects")
    ws.append(["Fictieve prospectlijst"])
    ws.append(["Uitleg (fictief)."])
    ws.append([None, "Benaderd", "→ uitleg"])
    ws.append([])
    ws.append(HEADER)
    for r in rows:
        ws.append(r)
    for _ in range(20):  # lege, opgemaakte rijen zoals in het echte bestand
        ws.append([None] * len(HEADER))
    salons = wb.create_sheet("Salons met boekingssysteem")
    salons.append(SALON_HEADER)
    for r in SALONS:
        salons.append(r)
    for _ in range(5):
        salons.append([None] * len(SALON_HEADER))
    wb.save(path)


here = Path(__file__).parent
workbook(BASE, here / "prospects-fictief.xlsx")
workbook(UPDATE, here / "prospects-fictief-update.xlsx")
salons_only(here / "salons-fictief.xlsx")
print("ok")
