# Datawijsheid — geïntegreerd analyse- en beleidsplatform

## Beslissing en doel

Datawijsheid wordt één geïntegreerde visuele analyseomgeving voor:
- dagelijkse schoolanalyses;
- vergelijking tussen scholen en vestigingsplaatsen;
- een overkoepelend beleidsdashboard voor het schoolbestuur en de koepel;
- benchmarking met provinciale en Vlaamse referentiewaarden waar definities en populaties vergelijkbaar zijn.

Het detailniveau is **instelling én vestigingsplaats/campus**, telkens wanneer de bron dat onderscheid betrouwbaar ondersteunt. De organisatiehiërarchie blijft leidend: koepel → schoolbestuur → school/instelling → vestigingsplaats.

De omgeving toont geen verzonnen of afgeleide cijfers zonder herleidbare bron. Niet-beschikbare, niet-toegankelijke of niet-vergelijkbare data worden zichtbaar als zodanig gemarkeerd.

## 1. Productervaring

### 1.1 Gemeenschappelijk analysekader

Alle dashboards gebruiken dezelfde contextbalk:
- organisatieniveau en geselecteerde organisatie-eenheid;
- instelling en vestigingsplaats (waar beschikbaar);
- schooljaar of peildatum;
- onderwijsniveau, onderwijsvorm, graad en studierichting (alleen wanneer relevant);
- regio of gemeente (alleen wanneer relevant);
- bronstatus en datum van laatste actualisatie.

Filters werken door over de actieve analyse. Een filter dat niet op een bron van toepassing is, wordt niet stilzwijgend genegeerd: de interface toont waarom die filter niet beschikbaar is.

### 1.2 Bestuursoverzicht

De startpagina toont een compacte beleidscockpit:
- leerlingenaantallen en evolutie;
- omkadering per eenheid;
- personeelsindicatoren zodra een geschikte bron gekoppeld is;
- onderwijsresultaten zodra de exports en definities gevalideerd zijn;
- afwezigheids- en kansengelijkheidsindicatoren waar toegelaten;
- regionale aantrekkingskracht;
- datadekking, actualiteit en kwaliteitswaarschuwingen.

Elke KPI toont waarde, eenheid, referentieperiode, bron en vergelijking. Geen enkele KPI wordt getoond als één getal wanneer onderliggende eenheden of populaties niet optelbaar zijn.

### 1.3 School- en campusprofiel

Elk schoolprofiel krijgt:
- kerncijfers en tijdreeksen;
- leerlingenpopulatie en studieaanbod;
- resultaten en schoolloopbanen;
- omkadering en personeelsinzet;
- leerlingenstromen op kaart;
- vergelijkingen met eigen scholen en passende referentiegroepen.

Een campusprofiel wordt alleen getoond als bronrecords een betrouwbare vestigingsplaatsidentificatie bevatten of via een gecontroleerde mapping aan een campus kunnen worden gekoppeld. Instellingscijfers worden nooit automatisch gekopieerd naar elke campus.

### 1.4 Vergelijking en drill-down

Van een koepelgrafiek kan worden doorgeklikt naar schoolbestuur, school en campus, met behoud van periode en indicator. Vergelijkingen tonen altijd:
- dezelfde indicator-definitie;
- dezelfde eenheid;
- dezelfde populatie;
- dezelfde periode/peildatum;
- dekkingsgraad en ontbrekende waarden.

## 2. Thematische domeinen en visualisaties

| Domein | Kernvisualisaties | Belangrijkste indicatoren |
|---|---|---|
| Leerlingen | KPI-tegels, lijn- en staafgrafieken, treemap, kaart | inschrijvingen, evolutie, instroom, uitstroom, verdeling per graad/leerjaar/studierichting |
| Onderwijsaanbod | aanbodmatrix, campuskaart, staafdiagram, overlapmatrix | ingerichte structuuronderdelen, aanbod per vestiging, regionale hiaten en overlap |
| Leerlingenkenmerken & gelijke kansen | gestapelde balken, trendgrafieken, spreidingsdiagram | OKI en afzonderlijke kenmerken, binnen privacy- en beschikbaarheidsgrenzen |
| Schoolloopbanen & resultaten | trendgrafieken, verdelingsgrafieken, cohortanalyse | attesteringen, studiebewijzen, zittenblijven, schoolse achterstand, doorstroom en vroegtijdig schoolverlaten |
| Aanwezigheden | tijdreeks, verdeling per afwezigheidscategorie, heatmap | aantallen/klassen halve dagen volgens de brondefinitie |
| Omkadering | tijdreeks per eenheid, samenstellingsgrafiek, schoolvergelijking | toegekende eenheden, overdrachten, netto-eenheden, soort omkadering en programma |
| Personeel | VTE-trends, leeftijds-/functieverdeling indien toegestaan, formatievergelijking | personeelsbestand en inzet; koppeling met eigen HR-data vereist voor detail per school |
| Regio & mobiliteit | choropleth, herkomst-bestemmingskaart, stromen | herkomstgemeenten, aantrekkingskracht, instroom- en uitstroomratio |
| Benchmark & beleid | benchmarkbalken, percentielpositie, correlatiematrix | vergelijkbare indicatoren op schoolbestuur, provincie en Vlaanderen |

## 3. Gecombineerde analyses

De volgende combinaties vormen de meerwaarde van het geïntegreerde platform:

1. **Leerlingengroei ↔ omkadering** — evolutie van leerlingen tegenover netto-omkadering, steeds per afzonderlijke eenheid.
2. **Leerlingenpopulatie ↔ resultaten** — verbanden met attesteringen, studiebewijzen en schoolse vorderingen, met waarschuwing dat correlatie geen causaliteit bewijst.
3. **Afwezigheden ↔ schoolloopbanen** — alleen op een gemeenschappelijk aggregatieniveau en met privacybescherming.
4. **Studieaanbod ↔ mobiliteit** — welke gemeenten en regio's leveren leerlingen voor welke studierichtingen en vestigingsplaatsen.
5. **Omkadering ↔ personeelsinzet** — toegekende middelen tegenover effectief ingevulde betrekkingen; vraagt eigen HR-/formatiegegevens.
6. **OKI ↔ ondersteuningsmiddelen** — kenmerken van de leerlingenpopulatie tegenover relevante GOK-/SES- of andere middelen, met correcte definities.
7. **Aanbod ↔ regionale demografie/instroom** — regionale groeikansen en mogelijke overlap of leemtes in het aanbod.

Elke gecombineerde analyse krijgt een expliciete datacontract-definitie: bronvelden, sleutels, aggregatie, noemer, eenheid, periode, ontbrekende waarden en privacyregels.

## 4. Datamodel en bronkoppeling

### 4.1 Canoniek datamodel

Bouw een brononafhankelijke laag met minimaal:
- `organization_unit`: SAPOV-organisatie-ID en type (koepel, schoolbestuur, instelling, vestiging);
- `source_organization`: bronidentificatie (instellingsnummer, vestigingsplaatsnummer, IM-nummer, scholengroep, net);
- `source_dataset`: bron, datasetversie, URL, publicatie-/extractiedatum, actualisatiefrequentie en licentie;
- `observation`: indicator, waarde, eenheid, periode/peildatum, populatie, dimensies en bronrecord;
- `indicator_definition`: formule, teller, noemer, eenheid, aggregatieregel en methodologische toelichting;
- `organization_mapping`: gecontroleerde relatie tussen bron-ID's en SAPOV-eenheden, met geldigheidsperiode en verificatiestatus;
- `data_quality_issue`: ontbrekende sleutels, ongeldige waarden, dubbels, afwijkende definities en onderdrukte cellen.

Bewaar ruwe brongegevens onveranderd naast genormaliseerde observaties. Elke grafiek moet terug te leiden zijn tot bron en definitie.

### 4.2 Identificatie en campusmapping

Gebruik instellingsnummer als primaire koppelsleutel voor instellinggegevens. Gebruik vestigingsplaats-/instellingslocatie-identificatie voor campusniveau. IM-, scholengroep-, koepel- en netnummers zijn aparte dimensies en mogen niet als synoniemen worden behandeld.

Voor elke mapping:
- expliciete bron-ID en SAPOV-ID;
- geldig vanaf/tot;
- status (voorstel, geverifieerd, afgewezen);
- verificator en tijdstip;
- mogelijkheid tot meerdere vestigingen per instelling.

### 4.3 Aggregatieregels

- Sommen zijn alleen toegestaan voor additieve aantallen en eenheden binnen dezelfde definitie.
- Percentages en ratio's worden opnieuw berekend uit teller en noemer; nooit gemiddelden van percentages zonder gewichten.
- Gemiddelden worden opnieuw berekend op basis van som en aantal of de bronmethodologie.
- Uren, punten, lestijden, lesuren en ambten blijven gescheiden.
- Programma's voltijds en deeltijds blijven onderscheiden wanneer de bron dit vereist.
- Momentopnamen en schooljaarstromen worden niet zonder methodologische reden gecombineerd.
- Ontbrekende waarden worden niet als nul geïnterpreteerd.

## 5. Bronregister en realistische beschikbaarheid

| Bron | Gebruik | Huidige status in SAPOV |
|---|---|---|
| AGODI generieke omkaderings-CSV | meerjarige omkadering basis/secundair en andere betrokken instellingen | dashboard en proxy aanwezig; live schema/records en schoolbestuurfilter moeten met echte respons gevalideerd worden |
| Dataloep mobiliteit | leerlingenstromen en aantrekkingskracht | eerste kaart/proxy aanwezig; CSV-schema en alle filtercombinaties moeten gevalideerd worden |
| Vlaamse Instellingsgegevens-API | instellingen, vestigingsplaatsen, onderwijsaanbod | proxy/verkenner aanwezig; API-key en gecontroleerde organisatie-ID-mapping vereist |
| Dataloep leerlingen en leerlingenkenmerken | aantallen en kenmerken | thematisch voorzien; afzonderlijke exports/velden en privacyregels nog koppelen |
| Dataloep schoolloopbanen | attesteringen, studiebewijzen, zittenblijven, vorderingen, vroegtijdig schoolverlaten | datasets afzonderlijk selecteren, downloaden en valideren |
| Dataloep afwezigheden | geaggregeerde afwezigheidsindicatoren | dataset en definities nog koppelen |
| Onderwijspersoneel-statistieken | provinciale/Vlaamse personeelscontext | publieke geografische aggregatie is niet automatisch schoolniveau |
| Eigen SAPOV-bronnen | HR, formatie, leerlingadministratie, campus- en beleidsdata | alleen koppelen na expliciete bron- en toegangsconfiguratie |

Geen bron wordt als "live" aangeduid vóór een succesvolle request, schema-validatie, recordvalidatie en controle van de actualisatiedatum.

## 6. Privacy, beveiliging en governance

- Respecteer bestaande Cloudflare Access-authenticatie en SAPOV-organisatiescopes.
- Een gebruiker ziet alleen gegevens waarvoor de organisatiecontext toegang verleent.
- Bovenliggende niveaus aggregeren alleen gegevens van toegankelijke onderliggende eenheden.
- Pas brongebonden onderdrukkings- en minimumgroepsregels toe; toon geen kleine groepen wanneer heridentificatie mogelijk is.
- Geen individuele leerling- of personeelsgegevens in publieke of brede dashboards.
- Audit bronimporten, mappingwijzigingen en indicator-definities.
- API-sleutels blijven Worker-secrets; nooit in browsercode.
- Scheid publieke gegevens, afgeschermde gegevens en eigen schoolbestuursgegevens in de broncatalogus.

## 7. Uitvoeringsfasen

### Fase 0 — Datainventaris en bronvalidatie
1. Alle relevante kennisplatformpagina's en datasets registreren.
2. Per bron: schema, definities, niveau, periode, actualisatie, licentie, privacy en download/API vastleggen.
3. Echte bronbestanden ophalen en parser/velden valideren.
4. Organisatie- en campus-ID's inventariseren.
5. Datadekking en ontbrekende gegevens per domein zichtbaar maken.

**Acceptatie:** geen indicator wordt gepubliceerd zonder gevalideerde bron, definitie, eenheid en aggregatieregel.

### Fase 1 — Geïntegreerde visuele cockpit
1. Gemeenschappelijke context/filterbalk.
2. Bestuursoverzicht met alleen gevalideerde KPI's.
3. School- en campusprofielen.
4. Drill-down van bestuur naar school en campus.
5. Bronstatus, actualisatiedatum en kwaliteitswaarschuwingen per visualisatie.

**Acceptatie:** dezelfde filters en indicatoren gedragen zich consistent op elk toegestaan organisatieniveau.

### Fase 2 — Thematische dashboards
1. Leerlingen en mobiliteit uitbreiden.
2. Onderwijsaanbod en regionale positionering koppelen.
3. Omkaderingsdashboard afronden en valideren.
4. Schoolloopbanen, resultaten en afwezigheden toevoegen.
5. Leerlingenkenmerken en gelijke kansen toevoegen waar privacy en beschikbaarheid dit toelaten.

### Fase 3 — Gecombineerde beleidsanalyses
1. Leerlingengroei versus omkadering.
2. Aanbod versus regionale instroom.
3. Leerlingenkenmerken versus resultaten.
4. Afwezigheden versus schoolloopbanen.
5. Omkadering versus effectieve personeelsinzet via eigen HR-data.

**Acceptatie:** iedere gecombineerde analyse documenteert haar populatie, sleutels, formule, ontbrekende data en beperkingen.

### Fase 4 — Benchmarking en signalering
1. Referentiegroepen bepalen (onderwijsniveau, type, regio en vergelijkbare populatie).
2. Vlaamse/provinciale benchmarks toevoegen.
3. Trendbreuken en uitzonderlijke evoluties signaleren.
4. Rapporten exporteren naar PDF/CSV en periodieke bestuursrapportage ondersteunen.

**Acceptatie:** benchmarks vergelijken uitsluitend gelijkwaardige indicatoren en tonen de referentiepopulatie.

## 8. Prioriteiten voor de eerstvolgende ontwikkelstap

1. Maak het bronregister compleet op basis van alle kennisplatformpagina's.
2. Valideer de twee bestaande databronnen (leerlingenstromen en AGODI-omkadering) met echte CSV-records.
3. Bouw de bron-ID → SAPOV-instelling → campusmapping.
4. Implementeer de canonieke indicator-/observatielaag en correcte aggregatiefuncties.
5. Bouw de gemeenschappelijke bestuurcockpit en school-/campusprofielen op basis van gevalideerde indicatoren.
6. Koppel daarna de overige Dataloep-datasets in plaats van ze als niet-gevoede dashboardmodules te laten staan.

## 9. Huidige technische uitgangssituatie

De bestaande implementatie bevat al:
- Datawijsheid-pagina en thematische modulekaarten;
- leerlingenstromenkaart en bronproxy;
- Vlaamse instellingen-/vestigingsplaatsen-/onderwijsaanbod-proxy's;
- datasetimport en eenvoudige grafiekbouwer;
- D1-tabellen voor datasets, rijen en analyses;
- AGODI-omkaderingsdashboard met filters, grafieken, tabel en CSV-export;
- organisatiecontext en toegangscontrole.

Dit is een startpunt, geen volledig geïntegreerd dataplatform. Vooral bronvalidatie, campusmapping, de canonieke indicatorlaag, schoolloopbaan-/afwezigheidsdatasets, correcte ratio-aggregatie en het geïntegreerde bestuursoverzicht moeten nog worden gerealiseerd.

## 10. Niet-functionele eisen

- Responsief op desktop, tablet en smartphone.
- SAPOV/Richtpunt-huisstijl: #d7ad01, #555555, wit en zwart; Meta Pro Light waar beschikbaar.
- Grafieken toegankelijk met tekstuele labels, eenheden en tabulaire detailweergave.
- Grote CSV-bestanden server-side cachen en waar nodig per schooljaar of partitie laden.
- Brondata en afgeleide indicatoren versieerbaar maken.
- Geen automatische productie-uitrol vanuit deze feature branch.


## Aanvulling: geïntegreerde analyseomgeving

De huidige Datawijsheid-interface is uitgebreid met een beleidscockpit, twaalf thematische ingangen, zes gecombineerde beleidsanalyses, bronstatussen en directe downloads van de bronregisters. De analysecatalogus in `DATAWIJSHEID-ANALYSECATALOGUS.md` is de functionele referentie voor de verdere uitwerking.

De volgende onderdelen zijn in de feature branch zichtbaar geïntegreerd: thematische navigatie, gecombineerde analysevoorstellen, broncatalogusdownloads en aggregatiekeuze in de verkennende grafiekbouwer (som/gemiddelde/aantal/minimum/maximum). Dit betekent niet dat elke indicator al operationeel is. KPI's blijven leeg of tonen een status zolang de bron, schema, populatie, sleutels en berekeningswijze niet zijn gevalideerd.

De volgende ontwikkelstappen blijven noodzakelijk: (1) per schooljaar alle CSV-links en schema's verifiëren; (2) bronimport en datasetversiebeheer; (3) instelling-/vestigingsplaatsmapping; (4) canonieke indicatorcontracten; (5) gevalideerde leerlingen-, kenmerken-, loopbaan- en afwezigheidsdata; (6) privacyveilige benchmarking en gecombineerde analyses; (7) automatische signalen na voldoende historische dekking.

Deze uitbreiding blijft op `feature/sapoov-central-dashboard`. Er is geen productie-uitrol of PR-merge uitgevoerd.


## Aanvulling: organisatiebinding en gegevensafscherming

Datawijsheid gebruikt de globale gebruiker-organisatiebinding als maximale gegevensgrens. De afzonderlijke Datawijsheid-toegang en rol worden daarmee doorsneden. Een schoolgebruiker kan het bestuurs- of koepelniveau selecteren, maar de gegevenswortel blijft de eigen school. Bestuurs- en koepelgebruikers krijgen alleen de scholen/besturen binnen hun expliciete binding. De superadmin kan alles raadplegen.

De Worker filtert AGODI- en Dataloep-CSV's en Onderwijs-API-JSON server-side op officiële instellingsnummers. Datasetcatalogus, datasetrijen en imports gebruiken dezelfde effectieve scope. Imports op bestuurs- en koepelniveau vereisen een herkenbare officiële instellingsnummerkolom; een CSV met organisatie-ID's wordt tegen het toegestane bereik gevalideerd. Datawijsheid-leesrechten en importrechten zijn gescheiden.
