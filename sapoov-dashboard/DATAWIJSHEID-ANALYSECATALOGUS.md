# Datawijsheid — analysecatalogus en functionele specificatie

## Doel

Deze catalogus beschrijft de geïntegreerde analyseomgeving voor beleidsmedewerkers, schoolbesturen, directies en campusteams. De interface groepeert analyses volgens beleidsvragen en maakt zichtbaar of een analyse al gevoed wordt door gevalideerde gegevens, gedeeltelijk beschikbaar is of nog bronkoppelingen vereist.

## Organisatie- en filtercontext

Alle analyses erven dezelfde context:
- organisatiehiërarchie: koepel → schoolbestuur → instelling → vestigingsplaats;
- schooljaar en, waar van toepassing, teldatum;
- onderwijsniveau, onderwijsvorm, graad, leerjaar en studierichting;
- regio/gemeente;
- referentiegroep en bronstatus.

Een filter wordt alleen toegepast wanneer de bron de dimensie ondersteunt. Niet-toepasselijke filters worden expliciet gemeld. Instellingscijfers worden niet gekopieerd naar campussen. Campusanalyses vereisen een geverifieerde vestigingsplaats-ID.

## Thematische dashboards

| Domein | KPI's en analyses | Visualisaties | Status |
|---|---|---|---|
| Strategische cockpit | leerlingenpopulatie, omkadering, schoolloopbanen, mobiliteit, datadekking | KPI-tegels, tijdreeksen, kwaliteitsstatus | Cockpit geïntegreerd; KPI's wachten op gevalideerde bronkoppelingen |
| Leerlingen | aantallen, evolutie, instroom, uitstroom, kenmerken, verdeling per graad/leerjaar/richting | lijn, gestapelde balk, treemap, heatmap | Bronnenregister aanwezig; extra Dataloep-CSV's te valideren |
| Onderwijsaanbod | aanbod per campus, richting, graad, regionale hiaten en overlappingen | aanbodmatrix, treemap, kaart, rangschikking | API-verkenner aanwezig; mapping vereist |
| Instellingen | besturen, instellingen, vestigingsplaatsen en locaties | hiërarchische tabel, kaart, profiel | API-proxy/verkenner aanwezig |
| Schoolloopbanen | oriënteringsattesten, zittenblijven, studiebewijzen, vorderingen, doorstroom en vroegtijdig schoolverlaten | cohortanalyse, Sankey, trend, heatmap | Historische CSV-bronnen nog per dataset te valideren |
| Aanwezigheden | afwezigheidscategorieën, frequentie en evolutie | tijdreeks, verdelingsgrafiek, heatmap | Bronselectie en definities te valideren |
| Personeel en omkadering | toegekende middelen per eenheid/programmacode, personeelscontext, inzet | tijdreeks, samenstelling, schoolvergelijking, detailtabel | AGODI-dashboard aanwezig; personeelsinzet vereist eigen HR/formatiebron |
| Regio en mobiliteit | herkomst, aantrekkingskracht, instroom en uitstroom per gemeente | choropleth, stroomkaart, herkomst-bestemmingsmatrix | Leerlingenstromenkaart aanwezig |
| Vlaamse toetsen | vaardigheidsniveaus, schoolfeedback, vergelijkbare scholen, evolutie | gestapelde balk, benchmark, cohortgrafiek | Publieke resultaten en vertrouwelijke schoolfeedback afzonderlijk te koppelen |
| Benchmarking | positie tegenover Vlaanderen, provincie en vergelijkbare scholen | benchmarkbalk, boxplot, spreidingsdiagram, radar | Referentiegroepen en definities te bepalen |
| Samenhang | combinaties tussen leerlingen, omkadering, resultaten, afwezigheden, aanbod en mobiliteit | spreidingsdiagram, correlatiematrix, gecombineerde tijdreeks | Datacontracten en gemeenschappelijke sleutels vereist |
| Signalen | trendbreuken, uitzonderlijke groei/daling, afwijkende waarden en datakwaliteit | signaalkaarten, trendannotaties, control charts | Na bronvalidatie en referentieperiode |
| Bronnen en kwaliteit | URL, download, schooljaar, actualisatie, schema, dekking, licentie, beperkingen | bronregister, statuslabels, kwaliteitsrapport | CSV-register beschikbaar |

## Gecombineerde beleidsanalyses

### 1. Leerlingengroei versus omkadering
- Sleutels: schooljaar, instellingsnummer; campus alleen bij gevalideerde locatie-ID.
- Indicatoren: leerlingenaantal en toegekende/netto-omkadering.
- Eenheden: afzonderlijke reeksen voor uren-leraar, punten, lestijden, lesuren, uren en ambten.
- Visualisatie: twee tijdreeksen of genormaliseerde index (startjaar = 100), nooit een optelsom van verschillende eenheden.
- Beperking: toegekende middelen zijn geen effectieve personeelsinzet.

### 2. Leerlingenkenmerken versus schoolloopbanen
- Sleutels: onderwijsniveau, instelling/vestiging waar ondersteund, schooljaar en vergelijkbare populatie.
- Indicatoren: afzonderlijke leerlingenkenmerken/OKI-componenten versus zittenblijven, attesteringen of studiebewijzen.
- Visualisatie: spreidingsdiagram en geaggregeerde vergelijkingen.
- Beperking: ecologische correlatie bewijst geen individueel verband of causaliteit.

### 3. Afwezigheden versus schoolloopbanen
- Sleutels: schooljaar, onderwijsniveau, school/vestiging indien beschikbaar.
- Indicatoren: afwezigheidscategorieën versus zittenblijven en vroegtijdig schoolverlaten.
- Visualisatie: tijdreeksen en spreidingsdiagram.
- Beperking: bronpopulaties, peildata en definities moeten overeenstemmen; kleine groepen worden afgeschermd.

### 4. Onderwijsaanbod versus regionale mobiliteit
- Sleutels: studierichting/structuuronderdeel, vestigingsplaats, herkomstgemeente en schooljaar.
- Visualisatie: herkomst-bestemmingsmatrix, kaart, aanbod- en marktaandeelgrafiek.
- Beperking: codes en nomenclatuur moeten tussen bronnen worden geharmoniseerd.

### 5. Omkadering versus effectieve personeelsinzet
- Sleutels: instellingsnummer, geldigheidsperiode, personeelscategorie en eenheid.
- Visualisatie: toegekende middelen naast ingevulde betrekkingen en vacatures.
- Vereiste: eigen HR-/formatiegegevens met expliciete toegangscontrole; geen individuele personeelsdata in brede dashboards.

### 6. Vlaamse toetsen versus leerlingenpopulatie
- Sleutels: afnamejaar, toets, onderwijsniveau, instelling en vergelijkbare referentiegroep.
- Visualisatie: vaardigheidsniveaus A–E en geaggregeerde kenmerken.
- Beperking: schoolfeedback is vertrouwelijk via Mijn Onderwijs; leerlingenfeedback blijft buiten het algemene dashboard.

## Indicatorcontract en aggregatie

Elke gepubliceerde indicator moet een contract bevatten:
- unieke indicatorcode en naam;
- definitie en methodologische toelichting;
- bron, datasetversie, URL en publicatiedatum;
- teller, noemer en formule waar van toepassing;
- eenheid, populatie, dimensies en periode;
- organisatieniveau en bron-ID-koppeling;
- aggregatieregel (som, gewogen ratio, gemiddelde op basis van som/aantal, niet-optelbaar);
- privacy-/onderdrukkingsregel;
- datakwaliteitsstatus en laatste validatiemoment.

Regels:
1. Percentages worden herberekend uit teller en noemer.
2. Gemiddelden worden gewogen of volgens de bronmethodologie herberekend.
3. Niet-additieve waarden worden nooit opgeteld.
4. Ontbrekende waarden blijven null en worden niet als nul geteld.
5. Uren, punten, lestijden, lesuren en ambten blijven afzonderlijk.
6. Momentopnamen, peildata en schooljaarstromen worden niet zonder methodologische reden gecombineerd.
7. Benchmarking gebeurt uitsluitend bij identieke definities, perioden, populaties en eenheden.

## Datakwaliteitsstatussen

- **Gevalideerd:** bronrequest, schema, inhoud, definities en periode gecontroleerd.
- **Voorlopig:** officiële voorlopige publicatie of lopende peildatum.
- **In opbouw:** bron bekend, maar schema/mapping/indicatorcontract nog niet volledig gevalideerd.
- **Niet beschikbaar:** geen publieke of geautoriseerde bron beschikbaar.
- **Onderdrukt:** bron of privacybeleid laat publicatie op dit detailniveau niet toe.

De status van een thema is niet hetzelfde als de status van elk afzonderlijk datapunt. Elke visualisatie moet haar eigen bronstatus tonen.

## Functionele integratie in de huidige interface

De Datawijsheid-pagina bevat nu:
- een geïntegreerde beleidscockpit met twaalf thematische ingangen;
- zes gecombineerde beleidsanalyses met expliciete bronvereisten;
- statuslabels voor bestaande en nog te valideren modules;
- links naar het volledige bronnenregister en het CSV-downloadregister;
- de bestaande leerlingenstromenkaart, omkaderingsanalyse, API-verkenner, CSV-import en datasetbibliotheek;
- een analysegrafiekbouwer met som, gemiddelde, aantal, minimum en maximum.

De grafiekbouwer is een verkennend hulpmiddel. De keuze 'gemiddelde' is ongewogen en mag niet worden gebruikt als officiële ratio of percentage zonder teller/noemer. De keuze 'som' is alleen geschikt voor additieve velden.

## Implementatievolgorde

1. Valideer de directe CSV-links en registreer de exacte download-URL per schooljaar.
2. Implementeer bronimporten met versiebeheer, checksums, schema-validatie en actualisatiedatum.
3. Bouw organisatie-ID- en vestigingsplaatsmapping met geldigheidsperioden en verificatiestatus.
4. Maak canonieke indicatorcontracten en berekeningsfuncties.
5. Koppel leerlingenaantallen, kenmerken, schoolloopbanen en afwezigheden.
6. Bouw school-/campusprofielen en benchmarks.
7. Activeer gecombineerde analyses na controle van sleutels, populaties en privacy.
8. Activeer automatische signalen pas na voldoende historische dekking en ingestelde drempels.

## Niet uitgerold

Deze wijzigingen zijn uitsluitend bedoeld voor de feature branch `feature/sapoov-central-dashboard`. Ze zijn niet gemerged naar productie en vereisen nog functionele, inhoudelijke, security- en datavalidatie.


## Historisch CSV-downloadregister

Het in-app downloadregister bevat 77 vermeldingen: schooljaarreeksen voor AGODI-omkadering, onderwijspersoneel, mobiliteit, vroegtijdig schoolverlaten en inschrijvingen hoger onderwijs, naast de actuele voorlopige leerlingenaantallen. De kolom `linkstatus` maakt onderscheid tussen URL's die in het bestaande bronregister zijn opgenomen en historische URL-patronen die nog afzonderlijk via HTTP én inhoudelijk moeten worden gevalideerd. Op dit moment zijn 68 vermeldingen expliciet patroon-kandidaten; ze worden niet als bevestigde downloads voorgesteld. De 9 overige vermeldingen hebben een URL uit het bestaande bronregister, maar ook die zijn niet allemaal in deze wijzigingsronde met een volledige download- en schema-validatietest doorlopen.


## Centrale indicatorenlaag — technische uitwerking

Migratie 0009 voegt een organisatiegebonden indicatorregister toe. Elk contract bevat bron en bronversie, definitie, populatie, periode, meeteenheid, organisatieniveau, dimensies, aggregatieregel en privacyregel. Ratio's en gewogen gemiddelden kunnen niet zonder expliciete teller/noemer of gewicht worden geregistreerd.

Indicatoren starten altijd als `in_opbouw`. De status `gevalideerd` vereist acht afzonderlijke bewijzen: bron, schema, definitie, populatie, periode, aggregatie, organisatie-ID-mapping en privacy. Alleen gebruikers met `data.manage` (of superadmin) kunnen contracten beheren of valideren. Elke wijziging en validatie wordt geaudit. De catalogus wordt binnen de actieve organisatiecontext getoond; er worden geen fictieve KPI-waarden of automatische bronclaims toegevoegd.
