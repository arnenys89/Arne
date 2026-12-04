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

## Omkaderingsdashboard (AGODI)

Het dashboard haalt de openbare meerjarige CSV op via:

`https://opendata.dataplatform-onderwijs.vlaanderen.be/omkaderingen/omkadering_generiek.csv`

De analyse gebruikt onder meer `SCHOOLJAAR`, `NUMMER_TOEPASSING`, `NUMMER_INSTELLING`, `NAAM_INSTELLING`, `NAAM_IM`, `NUMMER_OMKADERING`, `NAAM_OMKADERING`, `TOEGEKENDE_EENHEDEN`, `OVERDRACHTEN`, `NETTO_EENHEDEN`, `CODE_EENHEID`, `NAAM_EENHEID` en `SOORT_PROGRAMMA`.

Het dashboard:
- filtert gewoon en buitengewoon secundair onderwijs (toepassingen 3 en 4);
- biedt een filter op inrichtende macht (met automatische selectie van Provincie Oost-Vlaanderen indien aanwezig);
- laat een school, schooljaar, programma en eenheid kiezen;
- toont de evolutie, samenstelling, vergelijking tussen scholen en detail per soort omkadering;
- exporteert de gefilterde bronrijen naar CSV.

**Eenheden worden nooit over elkaar heen opgeteld.** Uren-leraar, punten, lestijden, lesuren, uren en ambten blijven afzonderlijk. Bij interpretatie moet ook rekening worden gehouden met de programma-indeling voltijds/deeltijds en met mogelijke wijzigingen tijdens het schooljaar. Het dashboard toont bronwaarden en berekent geen eigen normatieve personeelsformatie.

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


## Importkwaliteit en validatiestatus

Een CSV-import wordt niet automatisch als inhoudelijk gevalideerd beschouwd. De Worker controleert vóór opslag:
- 1 tot 80 kolommen en maximaal 5.000 gegevensrijen;
- niet-lege en na normalisatie unieke kolomnamen;
- een identieke kolomstructuur voor elke rij;
- uitsluitend scalaire celwaarden (tekst, getal, boolean of leeg);
- maximaal 10.000 tekens per cel;
- geen gereserveerde technische kolomnamen.

Na een geslaagde structuurcontrole krijgt de dataset de status `pending`. Dat betekent dat de import technisch leesbaar is, niet dat de betekenis, populatie, bron, periode, eenheden of aggregatieregels inhoudelijk zijn goedgekeurd. Bij imports met een officiële instellingsnummerkolom worden de rijen bovendien via de geverifieerde bron-ID-koppelingen aan de concrete school of campus gekoppeld. Interne organisatie-ID's worden eveneens per rij gecontroleerd. De rijgegevens worden bij het uitlezen opnieuw op de effectieve organisatiecontext gefilterd. Onbekende of dubbelzinnige bron-ID's worden geweigerd; ze worden niet onder de bovenliggende school of het bestuur weggeschreven. De analyseomgeving toont deze waarschuwing expliciet. De status `validated` mag pas worden toegekend na inhoudelijke controle van bron, definities, volledigheid, organisatie-ID's, periode en aggregatieregels.

Elke import wordt in het auditlog geregistreerd. De brondata blijft binnen de effectieve organisatiebinding en toepassingsrechten.

## Geïntegreerde beleidscockpit en analysethema's

De Datawijsheid-interface bevat nu een geïntegreerde beleidscockpit met twaalf thematische ingangen: strategisch overzicht, leerlingen, onderwijsaanbod, instellingen, schoolloopbanen, personeel/omkadering, regio/mobiliteit, aanwezigheden, Vlaamse toetsen, benchmarking, gecombineerde analyses en signalen. De cockpit toont bronstatussen en vermijdt fictieve KPI-waarden zolang de onderliggende indicator niet gevalideerd is.

De bestaande analyseomgeving blijft behouden: leerlingenstromenkaart, AGODI-omkaderingsdashboard, Vlaamse API-verkenner, eigen CSV-import, datasetbibliotheek en grafiekbouwer. De grafiekbouwer ondersteunt nu som, gemiddelde, aantal waarden, minimum en maximum. De interface waarschuwt dat gemiddelden ongewogen zijn en dat sommen alleen geschikt zijn voor additieve waarden. Voor officiële percentages en ratio's blijft een gevalideerde teller/noemer-berekening vereist.

Bronregisters zijn ook beschikbaar als download vanuit de Datawijsheid-pagina:
- `/datawijsheid-bronnen.csv` — 27 geregistreerde bronnen met schooljaar, omschrijving, CSV-URL indien bekend en bronpagina.
- `/datawijsheid-csv-downloads.csv` — overzicht van concrete CSV-downloads.

Zie ook [DATAWIJSHEID-ANALYSECATALOGUS.md](./DATAWIJSHEID-ANALYSECATALOGUS.md) voor de beleidsvragen, indicatorcontracten, gecombineerde analyses, aggregatieregels, datakwaliteitsstatussen en verdere implementatievolgorde.

**Status:** de cockpit en navigatie zijn geïntegreerd in de feature branch. Niet alle thema's zijn al gevoed met gevalideerde brondata. Vooral leerlingendata, leerlingenkenmerken, schoolloopbanen, afwezigheden, Vlaamse toetsen, benchmarking en gecombineerde analyses vereisen nog bronvalidatie, sleutel-/campusmapping en indicatorcontracten. De feature branch is niet uitgerold.


Het in-app historische CSV-downloadregister bevat 77 vermeldingen over meerdere schooljaren. Daarvan zijn 68 URL's expliciet als historische patroon-kandidaten gemarkeerd en nog niet afzonderlijk via HTTP en inhoudelijk gevalideerd. Ze worden dus niet als bevestigde downloads voorgesteld. De 9 overige vermeldingen komen uit het bestaande bronregister; ook daarvoor is niet voor elke link een volledige download- en schema-validatietest uitgevoerd.


## Organisatiebinding en privacy-afscherming

Datawijsheid vereist drie gelijktijdige voorwaarden: een globale organisatiebinding van de gebruiker, expliciete toegang tot de toepassing en een bevestigde Datawijsheid-rol. De gegevensscope is de doorsnede van deze drie rechten. Een gebruiker met een schoolbinding die de bestuurs- of koepelcontext selecteert, blijft beperkt tot de eigen school en vestigingsplaatsen. De datasetbibliotheek, datasetrijen en CSV-import gebruiken dezelfde server-side scope. Voor AGODI, Dataloep en de Onderwijs-API worden officiële instellingsnummers gebruikt om ruwe bronresponsen server-side te filteren. Zonder valide mapping of herkenbare bronkolom geeft SAPOV geen ongefilterde data vrij.

De Datawijsheid-rollen worden in migratie 0008 aangemaakt: **Lezer** (data.read) en **Databeheerder** (data.read + data.import). Alleen de Databeheerder kan eigen CSV-datasets importeren; de backend controleert dit ook wanneer de import rechtstreeks via de API wordt aangeroepen.

Imports worden eveneens server-side begrensd. Een CSV met interne organisatie-ID's of officiële instellingsnummers wordt tegen het toegestane gegevensbereik gecontroleerd. Voor imports op bestuurs- en koepelniveau is een herkenbare officiële instellingsnummerkolom verplicht. De gebruiker kan geen dataset op een hoger organisatieniveau opslaan dan de eigen effectieve scope toestaat. Lezers kunnen de importinterface niet gebruiken en de backend weigert imports zonder de rechtensleutel `data.import`.


## Centrale indicatorenlaag (migratie 0009)

De indicatorcatalogus gebruikt vaste indicatorcontracten. Een contract legt minimaal vast: unieke code en naam, inhoudelijke definitie, officiële bron en bronversie, meeteenheid, populatie, schooljaar-/peildatumdefinitie, organisatieniveau, dimensies, aggregatieregel en privacy-/onderdrukkingsregel. Ratio's vereisen expliciete teller- en noemervelden; gewogen gemiddelden vereisen een waarde- en wegingsveld.

De backend weigert onvolledige contracten. Een indicator wordt bij registratie altijd als `in_opbouw` opgeslagen. Publicatie als `gevalideerd` vereist afzonderlijke bevestiging van bron, schema, definitie, populatie, periode, aggregatie, organisatie-ID-mapping en privacy. De validatieacties worden in het auditlog geregistreerd. Alleen superadmin en gebruikers met de toepassingsmachtiging `data.manage` kunnen contracten beheren of valideren.

De nieuwe interface toont de indicatorcatalogus binnen de actieve organisatiecontext. De catalogus bevat nog geen automatisch aangemaakte beleids-KPI's: eerst moeten officiële datasets en hun mappings worden gecontroleerd. De indicatorenlaag is dus een gecontroleerd fundament, geen claim dat indicatorwaarden al beschikbaar zijn.


## Inhoudelijke datasetvalidatie

Naast de structurele CSV-controle is nu een afzonderlijke inhoudelijke validatiestap voorzien. Een databeheerder kan een dataset pas als gevalideerd markeren nadat negen controles expliciet zijn bevestigd: bron/herkomst, definities en kolommen, populatie, schooljaar/peildatum, eenheden/codes, volledigheid, organisatie-/campusmapping, aggregatieregels en privacy. De validatie wordt server-side gecontroleerd en geaudit. Wanneer dezelfde dataset over meerdere onderliggende organisaties is geïmporteerd, wordt de validatiestatus voor de overeenkomstige datasetgroep gelijkgetrokken. Imports blijven standaard `pending`; een geslaagde structuurcontrole alleen volstaat nooit.
