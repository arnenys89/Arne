# SAPOV Datawijsheid

## Wat is geïmplementeerd

- Thematische analyseomgeving: Leerlingen, Onderwijsaanbod, Instellingen, Schoolloopbanen, Regio & mobiliteit en Beleidsindicatoren.
- Historische leerlingenstromenkaart met schooljaar- en teldatumselectie.
- Beveiligde Worker-proxy voor de publieke onderwijs-API's:
  - Instellingen: `/instellingsgegevens/instelling/v2/instelling`
  - Vestigingsplaatsen: `/instellingsgegevens/instellingslocatie/v1/instellingslocatie`
  - Onderwijsaanbod secundair: `/instellingsgegevens/onderwijsaanbod_so/v2/administratievegroep`
  - Onderwijsaanbod basisonderwijs: `/instellingsgegevens/onderwijsaanbod_bao/v2/administratievegroep`
- CSV-import van eigen datasets (maximaal 2 MB en 5.000 rijen per import).
- Datasetbibliotheek per organisatiecontext.
- Grafiekbouwer (staaf, lijn en spreiding) voor geïmporteerde datasets.
- Hiërarchische aggregatie: bij een geselecteerde bovenliggende organisatie worden datasets van onderliggende organisatie-eenheden mee opgenomen. Numerieke waarden worden in de grafiek per categorie opgeteld.

## Vereiste configuratie voor de onderwijs-API's

De openbare Instellingsgegevens-API's vereisen een API-sleutel. Configureer deze als Cloudflare Worker-secret; zet de sleutel nooit in frontendcode of in `wrangler.toml`.

```bash
wrangler secret put ONDERWIJS_API_KEY
```

De Worker stuurt de sleutel door via de gedocumenteerde header `x-api-key`.

## Database en uitrol

Deze versie gebruikt de bestaande migratie `migrations/0007_datawijsheid.sql` voor de dataset- en analyse-tabellen. Voer de migratie uit op de juiste D1-database vóór de Worker-versie wordt uitgerold:

```bash
wrangler d1 migrations apply sapoov-central-identity --remote
wrangler deploy
```

Voer dit pas uit nadat de wijzigingen uit de feature branch zijn nagekeken en naar de productiebranch zijn samengevoegd.

## Databronnen en beperkingen

- Instellingen, instellingslocaties en onderwijsaanbod zijn publieke API-bronnen, maar vereisen een API-sleutel.
- Leerlingenstromen worden uit de openbare Dataloep-CSV opgehaald.
- Andere Dataloep-thema's (zoals attesteringen, zittenblijven, schoolse vorderingen en vroegtijdig schoolverlaten) zijn als analysethema opgenomen. Hun afzonderlijke exports moeten nog per dataset worden gekoppeld en inhoudelijk gevalideerd. Ze worden niet als live API-data voorgesteld.
- De generieke API-verkenner toont de ruwe bronrespons. De API-respons is nog niet automatisch gekoppeld aan alle interne organisatie-ID's; daarvoor moeten de API-filtervelden en identifiers per endpoint worden gemapt.
- De CSV-import valideert de bestandsstructuur, niet de inhoudelijke betekenis of volledigheid van elke kolom. Controleer definities en peildata vóór beleidsvergelijkingen.
- De grafiekbouwer telt numerieke waarden op. Gebruik gemiddelden, percentages en ratio's niet als optelbare waarden; die vereisen een afzonderlijke berekening op basis van teller en noemer.
