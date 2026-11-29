# SAPOV — hiërarchisch organisatierecht en gegevensafscherming

## Rechtenmodel

SAPOV gebruikt de organisatieboom:

`koepel → schoolbestuur → school → locatie/vestigingsplaats`

De superadmin legt eerst een **organisatiebinding** vast bij de gebruiker. Dit is het maximale organisatiebereik voor alle SAPOV-toepassingen. De gebruiker mag vervolgens:
1. de organisatie-eenheid waaraan die verbonden is openen;
2. de bovenliggende niveaus openen tot en met de koepel;
3. de onderliggende niveaus van de binding openen;
4. nooit een zusterorganisatie of een andere school openen die niet onder de organisatiebinding valt.

De rechtenmatrix kent daarnaast per toepassing een afzonderlijke toegangsscope en rol toe. De effectieve toegang is altijd de doorsnede van de globale organisatiebinding, de toepassingsscope en de rol. Een ruimere toepassingsscope kan de globale organisatiebinding nooit uitbreiden.

### Gegevensbereik is smaller dan contextzichtbaarheid

Het openen van een bovenliggend niveau geeft geen toegang tot alle gegevens onder dat niveau. De API berekent per geselecteerde context de gegevenswortels:
- schoolbinding + geselecteerd bestuur/koepel: de school als gegevenswortel, ook wanneer een toepassing op bestuursniveau is toegekend;
- schoolbinding + eigen school: de school en haar vestigingsplaatsen;
- schoolbinding + eigen campus: alleen die campus;
- bestuursbinding + geselecteerde koepel: het bestuur als gegevenswortel, dus alle scholen onder dat bestuur;
- bestuursbinding + geselecteerde school: alleen die school en haar vestigingsplaatsen;
- koepelbinding + geselecteerd bestuur/school/campus: alleen de geselecteerde afstammeling;
- superadmin: alle actieve organisatie-eenheden, of de volledige afstammelingen van de gekozen context.

Meerdere organisatiebindingen leveren een vereniging van de toegestane gegevenswortels op. Een gebruiker met twee expliciet toegewezen scholen kan dus beide scholen zien, maar geen derde school. De toepassingstoegang wordt vervolgens met deze globale binding doorsneden.

### Rollen

Rollen zijn eveneens aan een organisatie-eenheid gekoppeld. Een rol is alleen actief wanneer:
- de toepassingstoegang binnen het bereik geldig is;
- de roltoewijzing expliciet bevestigd is;
- de rol-eenheid op of onder een gegevenswortel ligt, of een bovenliggende eenheid van die gegevenswortel is.

Een rol op een zusterschool wordt niet zichtbaar of geldig doordat de gebruiker een bovenliggende bestuurscontext mag openen.

## Veiligheidsmaatregel voor bestaande rechten

Migratie `0006` kopieerde historische toepassingstoegang naar het schoolbestuursniveau. Uit die oude records kan niet betrouwbaar worden afgeleid of de gebruiker aan één school, een volledig bestuur of de koepel verbonden is.

Migratie `0008` voegt daarom `scope_verified` toe aan toepassingstoegang en roltoewijzingen. Bestaande records starten op `0` en worden niet als actief bereikanker gebruikt. De superadmin moet de juiste toepassingstoegang en rollen expliciet opnieuw aanvinken in de rechtenmatrix. Een nieuwe wijziging via de matrix zet `scope_verified=1`. Daarnaast moet de superadmin voor iedere gebruiker een globale organisatiebinding toevoegen in het paneel **Organisatiebinding van gebruiker**. Nieuwe bindingen worden expliciet bevestigd opgeslagen.

Dit voorkomt dat een historisch bestuursrecht onbedoeld toegang tot alle scholen blijft geven. Het betekent ook dat bestaande gebruikers pas opnieuw toegang krijgen nadat zowel hun globale organisatiebinding als hun toepassingsscope en rol gecontroleerd zijn.

## Gegevensbronafscherming

De centrale API geeft geen ruwe, organisatiebrede onderwijsdataset aan een gewone gebruiker door:
- AGODI-omkadering wordt server-side gefilterd op toegestane instellingsnummers.
- Dataloep-leerlingenstromen worden server-side gefilterd op toegestane instellingsnummers.
- Onderwijs-API-resultaten worden server-side gefilterd op herkenbare instellingssleutels.
- Als een mapping ontbreekt of de bronstructuur niet veilig kan worden herkend, faalt de aanvraag gesloten met een foutmelding. Er wordt dan geen ongefilterde data vrijgegeven.
- Superadmin mag de volledige brondata raadplegen.

De tabel `user_organization_memberships` beheert de globale organisatiebindingen van gebruikers. De tabellen `user_application_access_scopes` en `user_application_role_scopes` blijven de afzonderlijke toepassingstoegang en rollen beheren. De tabel `organization_unit_source_ids` beheert de koppeling tussen SAPOV-organisatie-eenheden en officiële bron-ID's. Ondersteunde bronsystemen:
- `agodi`
- `dataloep`
- `onderwijs`

Een bron-ID is uniek binnen één bronsysteem. De mapping wordt uitsluitend door de superadmin beheerd via **Gebruikersbeheer → Officiële instellingsnummers koppelen**.

## Datawijsheid-datasets

Datasetcatalogus en rijen worden op de server beperkt tot de gegevenswortels van de gebruiker. De browser mag geen ruimere context afdwingen door een andere `organizationUnitId` in de URL of API-aanroep te plaatsen.

Een CSV-import wordt opgeslagen onder de enige toegestane gegevenswortel. Wanneer een gebruiker meerdere afzonderlijke schoolankers heeft, moet die eerst één school of campus selecteren voor de import. Zo wordt een import niet onbedoeld aan een bestuurs- of koepelcontext gekoppeld.

## Superadmin

De centrale superadmin wordt uitsluitend bepaald door de Worker-secret `SUPERADMIN_EMAILS`. De README documenteert het bedoelde account. De superadmin:
- ziet alle organisatie-eenheden en actieve toepassingen;
- kan gebruikers, toepassingsrechten, rollen en bron-ID-koppelingen beheren;
- kan alle brondata en datasets raadplegen;
- blijft onderworpen aan de Cloudflare Access-authenticatie en de accountstatuscontrole.

## Operationele checklist

1. Voer migratie `0008_organization_source_mappings.sql` uit op D1.
2. Open Gebruikersbeheer en controleer alle records met het label `legacy`.
3. Selecteer iedere gebruiker en voeg diens globale organisatiebinding toe: school, bestuur of koepel.
4. Bevestig per toepassing de toepassingsscope en rol op het juiste niveau. De effectieve toegang blijft begrensd door de globale organisatiebinding.
5. Koppel de officiële AGODI-, Dataloep- en Onderwijs-API-instellingsnummers.
6. Test met minstens vier testaccounts: campus/school, schoolbestuur, koepel en superadmin.
7. Test expliciet dat een schoolgebruiker via bestuur en koepel geen andere school kan opvragen.
8. Test API-aanroepen rechtstreeks, niet alleen de zichtbare keuzelijst in de browser.
9. Controleer auditlog, D1-migratie en Cloudflare Access-configuratie.
10. Pas na geslaagde acceptatietest en expliciete goedkeuring mag de wijziging naar productie.

## Belangrijke beperking

De code filtert de huidige bronproxies fail-closed. De precieze CSV-kolomnamen en JSON-instellingssleutels moeten tijdens de acceptatietest tegen actuele bronresponsen bevestigd worden. Een ontbrekende sleutel levert een foutmelding op, geen ongefilterde dataset. Dit voorkomt dat een nog niet gevalideerde bronmapping als veilige filter wordt beschouwd.
