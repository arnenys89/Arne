# SAPOOV — technisch logboek en foutmonitoring

**Productie:** `sapoov.be` (beheerdersinterface) en de actieve SAPOOV-hosts  
**Status:** centrale logginglaag en Cloudflare Observability actief; browserintegratie gedeeltelijk uitgerold.

## Architectuur

- Worker: `sapoov-logging`
- Productie-D1: `sapoov-central-identity` (`2c1c8a88-bd61-4238-a5b1-2cab0b0baa4e`)
- Workerbroncode: `sapoov-dashboard/src/logging-worker.js`
- Browserclient: `sapoov-dashboard/public/sapoov-logging.js`
- D1-migraties: `sapoov-dashboard/migrations/0015_technical_logging.sql` en `0016_logging_ingest_rate_limit.sql`

De logging-Worker gebruikt dezelfde Cloudflare Access JWT-validatie als de centrale SAPOOV-omgeving en zoekt de ingelogde gebruiker op in de centrale `users`-tabel. De browserclient kan beperkte, gesaneerde foutgegevens insturen vanaf SAPOOV-hosts. Niet-geauthenticeerde browser-ingestie is beperkt tot 60 verzoeken per IP per minuut en maximaal 20 gebeurtenissen per aanvraag. Indien een Access-identiteit aanwezig is, wordt de gebruiker intern gekoppeld. De uitlees-API is uitsluitend toegankelijk voor de superadministrator en de bestaande rol `richtpunt-dashboard-administrator`.

## Routes

- `www.sapoov.be/api/logging/*` (browser-ingestie)
- `sapoov.be/api/logging/*` (beveiligde beheerders-API)
- `professionalisering.sapoov.be/api/logging/*`
- `aanmelden.sapoov.be/api/logging/*`

Beta-hosts zijn uitdrukkelijk uitgesloten.

## Beheerdersinterface

- URL: `https://sapoov.be/technisch-logboek`
- Worker: `sapoov-logging-ui`
- Route: `sapoov.be/technisch-logboek*`
- De pagina haalt uitsluitend de beveiligde logging-API op; autorisatie op de gegevens gebeurt server-side door `sapoov-logging`.

## Cloudflare Observability

Voor de actieve productie-Workers is Cloudflare Observability ingeschakeld met 100% sampling voor requests, traces en logs, invocation logs, persistente opslag, real-time Issues en redactie van querystrings. Dit werd via de Worker Script Settings ingesteld, zonder de applicatiecode te wijzigen. Beta-Workers zijn uitgesloten.

Ingeschakelde Workers: `sapoov`, `sapoov-identity-api`, `sapoov-activiteitenplatform`, `sapoov-bestelplatform-api`, `sapoov-bestelplatform-gateway`, `sapoov-datawijsheid-router`, `sapoov-doelennetwerk`, `sapoov-werkplekreservatie-frontend`, `sapoov-professionalisering-frontend`, `calendar-bridge`, `sapoov-ai`, `richtpunt-werkplekreservatie`, `richtpunt-werkplekreservatie-agenda` en `richtpunt-werkplekreservatie-v2`.

## API

- `GET /api/logging/health`: gecontroleerde status van de loggingservice.
- `GET /api/logging/client.js`: browserfoutregistratieclient.
- `POST /api/logging/ingest`: beveiligde registratie van maximaal 20 gebeurtenissen per aanvraag.
- `GET /api/logging/events`: alleen voor loggingbeheerders; maximaal 200 gebeurtenissen, met filters op toepassing, ernst, periode en fouttekst.
- `GET /api/logging/summary`: alleen voor loggingbeheerders; totalen voor fouten, kritieke fouten, waarschuwingen en gebeurtenissen van vandaag.

## D1-tabellen

- `sapoov_technical_logs`: technische gebeurtenissen en foutmeldingen.
- `sapoov_log_alert_state`: telling en laatste registratietijd van foutfingerprints.
- `sapoov_log_ingest_limits`: tijdelijke IP-hash-gebaseerde limieten voor browser-ingestie.

Ernstniveaus: `debug`, `info`, `warning`, `error`, `critical`.  
Categorieën: `frontend`, `backend`, `api`, `network`, `performance`, `security`, `deployment`, `system`.

De browserclient registreert JavaScript-fouten, niet-afgevangen Promise-fouten, mislukte netwerkverzoeken, HTTP-responsen vanaf 400 en trage paginaladingen. De client registreert geen formulierinhoud of request bodies. Berichten en stacks worden begrensd; patronen voor tokens, wachtwoorden, e-mailadressen en Belgische rijksregisternummers worden geredigeerd. De actor wordt intern gekoppeld; de e-mail wordt in het logrecord gehasht.

## Reeds gekoppelde frontendpagina's

De scriptverwijzing naar `/api/logging/client.js` is toegevoegd aan:
- SAPOOV-dashboard
- Dashboardpagina's Beleidskompas, Datawijsheid en Werkplekreservatie
- Bestelplatform
- Doelennetwerk
- Beleidskompas
- Calendar Bridge
- Aanmelden
- Professionalisering

De dashboarddeployment met de beheerlink is als geslaagd bevestigd. De eerdere gewijzigde frontendpagina's voor Bestelplatform, Beleidskompas, Aanmelden en Professionalisering werden eveneens uitgerold. De integratie in Doelennetwerk en Calendar Bridge is nog niet end-to-end bevestigd.

## Belangrijke resterende integratiestappen

1. De server-side code van elke Worker/API moet nog afzonderlijk worden geïnstrumenteerd voor interne exceptions, mislukte databasebewerkingen, time-outs en achtergrondtaken. De browserclient kan alleen zichtbare frontend- en netwerkfouten registreren.
2. Er is nog geen e-mail-, Teams- of pushnotificatiekanaal gekoppeld. De tabel `sapoov_log_alert_state` houdt foutfrequenties bij; dit is nog geen actieve externe waarschuwing.
3. De logboek-API is beveiligd en uitleesbaar door ChatGPT via de gekoppelde Cloudflare/D1-beheerverbinding. Een afzonderlijke ChatGPT-plugin of automatische AI-diagnose op de achtergrond is nog niet ingericht.
4. De effectieve toegang van de huidige Access-identiteit tot de beheerders-API moet na aanmelden worden gecontroleerd. Beheer is beperkt tot de bestaande rollen `superadmin` en `richtpunt-dashboard-administrator`.
5. De browserclient moet nog in alle overige actieve productie-interfaces en door Workers gegenereerde HTML worden opgenomen. Beta blijft buiten scope.

## Beheer en privacy

Logregels bevatten geen wachtwoorden, Access-tokens, volledige sessies of request bodies. De gegevens zijn technisch en operationeel bedoeld. Voor leerling- en personeelsgegevens geldt dat logberichten geen inhoudelijke dossierinformatie mogen bevatten. Stel vóór productiebreed gebruik een formele bewaartermijn en periodieke verwijdering in.

## Implementatiecontrole

- Centrale D1-tabellen aangemaakt in productie.
- Migratie `0015_technical_logging.sql` geregistreerd in `d1_migrations`.
- Worker `sapoov-logging` gepubliceerd.
- Drie productie-Worker-routes gekoppeld.
- Browserclient uitgerold op bovenstaande pagina's.
- Test met een echte Access-sessie en end-to-end opslag van een foutmelding moet nog gebeuren.
