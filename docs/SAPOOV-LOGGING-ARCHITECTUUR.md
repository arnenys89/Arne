# SAPOOV — technisch logboek en foutmonitoring

**Productie:** `www.sapoov.be`  
**Status:** centrale logginglaag actief; frontend-instrumentatie gedeeltelijk uitgerold.

## Architectuur

- Worker: `sapoov-logging`
- Productie-D1: `sapoov-central-identity` (`2c1c8a88-bd61-4238-a5b1-2cab0b0baa4e`)
- Workerbroncode: `sapoov-dashboard/src/logging-worker.js`
- Browserclient: `sapoov-dashboard/public/sapoov-logging.js`
- D1-migratie: `sapoov-dashboard/migrations/0015_technical_logging.sql`

De logging-Worker gebruikt dezelfde Cloudflare Access JWT-validatie als de centrale SAPOOV-omgeving en zoekt de ingelogde gebruiker op in de centrale `users`-tabel. Alleen actieve SAPOOV-gebruikers kunnen gebeurtenissen insturen. Alleen gebruikers met `superadmin` of `richtpunt-dashboard-administrator` kunnen loggegevens uitlezen.

## Routes

- `www.sapoov.be/api/logging/*`
- `professionalisering.sapoov.be/api/logging/*`
- `aanmelden.sapoov.be/api/logging/*`

Beta-hosts zijn uitdrukkelijk uitgesloten.

## Beheerdersinterface

- URL: `https://www.sapoov.be/technisch-logboek`
- Worker: `sapoov-logging-ui`
- Route: `www.sapoov.be/technisch-logboek*`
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

Ernstniveaus: `debug`, `info`, `warning`, `error`, `critical`.  
Categorieën: `frontend`, `backend`, `api`, `network`, `performance`, `security`, `deployment`, `system`.

De browserclient registreert JavaScript-fouten, niet-afgevangen Promise-fouten, mislukte netwerkverzoeken, HTTP-responsen vanaf 400 en trage paginaladingen. De client registreert geen formulierinhoud of request bodies. Berichten en stacks worden begrensd en eenvoudige patronen voor tokens/wachtwoorden worden geredigeerd. De actor wordt intern gekoppeld; de e-mail wordt in het logrecord gehasht.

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

De Pages-deployments voor de gewijzigde dashboard-, bestelplatform- en Beleidskompas-pagina's zijn als geslaagd gerapporteerd. De eerste aanmeld- en Professionalisering-deployments zijn geslaagd; de recentste commits met de expliciete app-identificatie waren bij de laatste controle nog in verwerking. Doelennetwerk en Calendar Bridge zijn nog niet als live geïnstrumenteerd bevestigd.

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
