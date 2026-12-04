# SAPOOV — technisch projectregister

**Peildatum:** 2 december 2026  
**Doel:** referentiedocument voor verdere ontwikkeling en beheer van de actieve SAPOOV-productieomgeving.

## 1. Omgevingsafspraken

- **Productie:** `https://www.sapoov.be`. Dit is de actieve omgeving.
- **Productiebroncode:** GitHub is toegestaan. Gebruik de bestaande repository en de juiste productiebranch per toepassing.
- **Beta:** `beta.sapoov.be` en de bijbehorende beta-projecten zijn gepauzeerd. Niet wijzigen, publiceren, migreren of als doelomgeving gebruiken zonder een nieuwe uitdrukkelijke opdracht.
- De aanwezigheid van beta-Workers, routes of D1-databases in Cloudflare is geen toestemming om ze te gebruiken.
- Wijzigingen aan productie gebeuren gecontroleerd: bron en branch controleren, impact op path-filtered Pages-projecten nagaan, tests uitvoeren en Cloudflare-deploymentstatus verifiëren.

## 2. GitHub-bronnen

### Centrale monorepository
- Repository: [arnenys89/Arne](https://github.com/arnenys89/Arne)
- Hoofdmap bevat verschillende applicaties en gedeelde backendonderdelen.
- Dashboard/productiebranch: `feature/sapoov-central-dashboard`
- Professionalisering-frontendbranch: `feature/professionalisering-frontend`
- Schoolwerkplanbranch: `feature/central-sapoov-roles-schoolwerkplan`

Belangrijke paden:
- `sapoov-dashboard/public/`: dashboardfrontend.
- `sapoov-dashboard/src/index.js`: centrale identity-/autorisatie-API en gegevensscopes.
- `sapoov-dashboard/migrations/`: D1-schema en migraties.
- `sapoov-login/`: aanmeld/welkomstpagina.
- `professionalisering/`: professionaliseringfrontend.
- `platforms/bestelplatform/`: bestelplatformfrontend.
- `platforms/activiteitenplatform/`: activiteitenplatform.
- `platforms/examenmaker/`: documentatie en integratiebestanden; de productie-Worker gebruikt code in `platforms/sapoov-dashboard/worker.js`.
- `platforms/doelennetwerk/`: doelennetwerkdocumentatie.
- `sapo-doelennetwerk/`: frontend en Worker-bron voor doelennetwerk.
- `beleidskompas/`: beleidskompas.
- `schoolwerkplan/`: schoolwerkplan.
- `calendar-sync/`: Calendar Bridge/synchronisatielogica.

### Afzonderlijke repository
- [arnenys89/Schoolreglement-POOV](https://github.com/arnenys89/Schoolreglement-POOV)
- Productiebranch volgens Cloudflare Pages-koppeling: `feature/central-sapoov-roles`.
- Let op: de README in deze repository vermeldt nog `main` als productiebranch. Cloudflare Pages is de actuele bron voor de gekoppelde productiebranch; documentatie moet later worden gelijkgetrokken.

## 3. Cloudflare Pages-projecten

Account/projectinventarisatie uitgevoerd in het Cloudflare-account van SAPOOV. De volgende Pages-projecten zijn aan GitHub gekoppeld:

| Pages-project | Domeinen | Repository / pad | Productiebranch |
|---|---|---|---|
| `sapoov-dashboard` | `www.sapoov.be`, `sapoov.be` | `arnenys89/Arne` — `/sapoov-dashboard` | `feature/sapoov-central-dashboard` |
| `sapoov-aanmelden` | `aanmelden.sapoov.be` | `arnenys89/Arne` — `/sapoov-login` | `feature/sapoov-central-dashboard` |
| `sapoov-professionalisering` | `professionalisering.sapoov.be` | `arnenys89/Arne` — `/professionalisering` | `feature/professionalisering-frontend` |
| `sapoov-beleidskompas` | geen eigen domein aangetroffen | `arnenys89/Arne` — `/beleidskompas` | `feature/sapoov-central-dashboard` |
| `sapoov-bestelplatform` | geen eigen domein aangetroffen | `arnenys89/Arne` — `/platforms/bestelplatform` | `feature/sapoov-central-dashboard` |
| `schoolwerkplan-poov` | geen eigen domein aangetroffen | `arnenys89/Arne` — `/schoolwerkplan` | `feature/central-sapoov-roles-schoolwerkplan` |
| `schoolreglement-poov` | geen eigen domein aangetroffen | `arnenys89/Schoolreglement-POOV` — repositoryroot | `feature/central-sapoov-roles` |

Cloudflare Pages-projecten zijn niet noodzakelijk de enige publicatiewijze. Verschillende toepassingen worden via Workers als paden onder `www.sapoov.be` aangeboden.

## 4. Productieroutering via Cloudflare Workers

De actieve zone is `sapoov.be`. De belangrijkste aangetroffen routes en scripts:

| Route/pad | Worker | Functie |
|---|---|---|
| `www.sapoov.be/*` (algemene host-/assetsafhandeling deels via specifieke routes) | `sapoov` en specifieke routers | centrale applicatieroutering |
| `www.sapoov.be/activiteitenplatform*` | `sapoov-activiteitenplatform` | activiteitenaanvragen en goedkeuring |
| `www.sapoov.be/bestelplatform/*` | `sapoov` | bestelplatformfrontend/route |
| `www.sapoov.be/bestelplatform/api/*` | `sapoov-bestelplatform-gateway` | API-gateway naar bestelplatform-API |
| `www.sapoov.be/professionalisering*` | `sapoov-professionalisering-frontend` | professionaliseringfrontend |
| `www.sapoov.be/api/professionalisering/*` | `sapoov-identity-api` | professionalisering-API |
| `www.sapoov.be/doelennetwerk*` | `sapoov-doelennetwerk` | doelennetwerk |
| `www.sapoov.be/datawijsheid*` en `/api/datawijsheid/*` | `sapoov-datawijsheid-router` | Datawijsheidrouter |
| `www.sapoov.be/werkplekreservatie*` | `sapoov-werkplekreservatie-frontend` | werkplekreservatiefrontend |
| `www.sapoov.be/api/werkplekreservatie/*` | `sapoov-werkplekreservatie-frontend` | werkplekreservatie-API-route |
| `www.sapoov.be/` en enkele dashboardassets/API-routes | `sapoov-datawijsheid-router` | dashboard- en Datawijsheid-gerelateerde afhandeling |
| `sapoov.be/*` | `sapoov-canonical-host` | canonieke host/redirect |

**Opmerking:** Worker-routes zijn specifiek en kunnen elkaar overlappen. Bij wijzigingen altijd de volledige routelijst en prioriteit controleren; niet alleen de route van één toepassing.

## 5. Centrale identiteit, rollen en gegevensafscherming

### Centrale identity-API
- Worker: `sapoov-identity-api`.
- D1-binding: `DB` → `sapoov-central-identity`.
- Cloudflare Access JWT wordt server-side gevalideerd.
- De API beheert gebruikers, applicaties, toepassingsrollen, rechten, organisatiebindingen, auditgebeurtenissen en gegevensscopes.
- API-contract volgens de projectdocumentatie: `GET /api/access/{application-id}`, met optionele organisatiecontext.
- Gekoppelde toepassingen moeten de originele `cf-access-jwt-assertion` server-side doorsturen.
- Rollen en permissies mogen nooit uitsluitend op basis van browserinvoer worden vertrouwd.
- De effectieve gegevensscope moet server-side toegepast worden op lezen, schrijven, exports, downloads en achtergrondtaken.

### Organisatiehiërarchie
De centrale organisatieboom is:
1. Koepel
2. Schoolbestuur
3. School
4. Locatie/vestigingsplaats

De organisatiebinding van een gebruiker bepaalt het maximale bereik. De toepassingsscope en rol worden daarmee doorsneden en kunnen dat bereik niet verruimen. Een schoolgebruiker krijgt dus geen gegevens van zuster-scholen doordat hij een bovenliggende bestuurs- of koepelcontext mag openen.

### Centrale D1
- Database: `sapoov-central-identity`
- ID: `2c1c8a88-bd61-4238-a5b1-2cab0b0baa4e`
- Belangrijke tabelfamilies die live zijn aangetroffen:
  - identiteit en rechten: `users`, `applications`, `roles`, `user_app_roles`, `user_application_access_scopes`, `user_application_role_scopes`, `user_organization_memberships`, `audit_events`
  - organisatie: `organization_units`, `organization_unit_source_ids`, `campuses`, `teams`, `team_members`
  - activiteiten: `activities`, `activity_approvals`, `activity_audit_log`
  - professionalisering: `prof_applications`, `prof_application_documents`, `prof_application_tasks`, `prof_approval_events`, `prof_audit_log`
  - werkplekreservatie: `wp_campuses`, `wp_floors`, `wp_rooms`, `wp_workstations`, `wp_reservations`, `wp_audit_logs`
  - drukkerij: `print_jobs`, `print_job_events`, `print_class_counts`, `print_user_preferences`
  - Datawijsheid: `datawijsheid_datasets`, `datawijsheid_rows`, `datawijsheid_analyses`, `datawijsheid_indicators`
  - AI: `ai_prompts`, `ai_models`, `ai_providers`, `ai_settings`, `ai_documents`, `ai_conversations`, `ai_messages`, `ai_token_usage`, `ai_audit_events`
  - dashboard: `dashboard_shortcuts`, `dashboard_shortcut_users`

### Migraties
De live `d1_migrations`-tabel van `sapoov-central-identity` bevat migraties `0001_identity.sql` tot en met `0014_dashboard_shortcuts.sql`. De migraties omvatten centrale identiteit/rollen, organisatiehiërarchie, gegevensscopes, Datawijsheid, bestaande organisatiebindingen, drukkerij en dashboardsnelkoppelingen.

## 6. Productie-Workers en databank-/opslagkoppelingen

| Worker | Vastgestelde bindingen | Rol |
|---|---|---|
| `sapoov-identity-api` | D1 `DB` → `sapoov-central-identity` | centrale identiteit en autorisatie |
| `sapoov-activiteitenplatform` | D1 `DB` → `sapoov-central-identity` | activiteiten gebruikt centrale identiteit/data |
| `sapoov-bestelplatform-api` | D1 `BESTEL_DB` → `sapoov-bestelplatform`; R2 `BESTEL_IMAGES` → `sapoov-bestelplatform-images`; service `IDENTITY_API` → `sapoov-identity-api` | bestelplatformbackend |
| `sapoov-bestelplatform-gateway` | service `BESTEL_API` → `sapoov-bestelplatform-api` | API-gateway |
| `sapoov` | service `BESTEL_GATEWAY`; D1 `DB` → live vastgesteld als `richtpunt-examenmaker`; KBO-configuratie en SAPO API-secret | centrale router en Examenmaker-gerelateerde backendroutes |
| `sapoov-professionalisering-frontend` | geen Worker-bindings aangetroffen | frontend; API via identity-API-route |
| `sapoov-werkplekreservatie-frontend` | geen Worker-bindings aangetroffen | frontend/route; backendkoppeling moet nader worden bevestigd |
| `sapoov-doelennetwerk` | KV `DATA` → bestaande doelennetwerkdataset | doelennetwerk |
| `sapoov-datawijsheid-router` | geen bindings aangetroffen | route/router; controleer eventuele proxy/service-integratie |

### Afzonderlijke D1-databases aangetroffen
| D1-database | Functie volgens naam/schema |
|---|---|
| `sapoov-central-identity` | centrale gebruikers, rollen, organisatie en gedeelde modules |
| `sapoov-bestelplatform` | bestellingen, catalogus, leveranciers, aankopen |
| `richtpunt-examenmaker` | examens en gebruikers |
| `calendar-bridge` | agenda's, events, OAuth- en synchronisatiestatus |
| `richtpunt-werkplekreservatie` | campussen, verdiepingen, lokalen, werkplekken en reservaties |
| `richtpunt-professionalisering` | aanvragen, documenten, taken, budgetregels en opvolging |
| `schoolreglement-poov` | aparte database voor Schoolreglementen |
| `sapoov-v2-identity` | beta/nieuwe architectuur; buiten scope |
| `sapoov-v2-platform` | beta/nieuwe architectuur; buiten scope |
| `sapoov-central-identity-preview` | previewdatabase; geen productiebron |

De D1-inventaris toont zowel centrale als oudere/afzonderlijke databases. Een bestaande database mag niet verwijderd of samengevoegd worden zonder eerst de actuele Worker-bindings, gegevensinhoud, migratiestatus en herstelstrategie te controleren.

## 7. Toepassingsregister

| Toepassing | Frontend/publicatie | Backend/data | Integratiestatus |
|---|---|---|---|
| Dashboard | Pages `sapoov-dashboard` op `www.sapoov.be` | centrale identity-API en centrale D1 | centrale basis |
| Aanmelden | Pages `sapoov-aanmelden` op `aanmelden.sapoov.be` | verwijst door naar SAPOOV/Cloudflare Access; verzamelt volgens README geen wachtwoorden of persoonsgegevens | eenvoudige ingang |
| Activiteitenplatform | Worker-route `/activiteitenplatform` | Worker `sapoov-activiteitenplatform`, centrale D1, identity-API | centrale identiteit gedocumenteerd |
| Bestelplatform | Pages-project en route onder `/bestelplatform` | gateway → API-worker, eigen D1, R2-afbeeldingen, identity-service | centrale identiteit gekoppeld; gegevensscope per backend blijven testen |
| Examenmaker | route onder `/examenmaker`, code in `platforms/sapoov-dashboard/worker.js` | centrale Worker `sapoov`, D1 `richtpunt-examenmaker`, SAPO API-secret | centrale Access/Identity volgens README; live DB-binding controleren |
| Professionalisering | Pages-project en Worker-route | identity-API-routes, centrale D1 bevat `prof_*`-tabellen; oudere D1 bestaat ook | frontend/API aanwezig; exacte productiegegevensroute en eventuele oude DB-afhankelijkheid verifiëren |
| Werkplekreservatie | Worker-route onder `/werkplekreservatie` | centrale D1 bevat `wp_*`-tabellen; oudere D1 `richtpunt-werkplekreservatie` bestaat ook | Worker-bindingen en feitelijke API-backend nog nader te bevestigen |
| Doelennetwerk | Worker-route `/doelennetwerk` | KV-namespace `DATA` | centrale Identity volgens README |
| Datawijsheid | router/Worker-route `/datawijsheid` | centrale D1 en bronproxies/mappings | server-side gegevensscope beschreven; bronmapping moet per dataset gevalideerd blijven |
| Beleidskompas | Pages-project `sapoov-beleidskompas` | backend-/databankkoppeling niet volledig vastgesteld in deze inventaris | verdere inspectie nodig |
| Schoolwerkplan | Pages-project `schoolwerkplan-poov` | statische content in `content.json`, Cloudflare Access | statische toepassing |
| Schoolreglementen | aparte Pages-repository en D1 | Firebase/Firestore-configuratie volgens README; Cloudflare Access-sessie | configuratie en productiebranchdocumentatie controleren |
| Calendar Bridge | Worker `calendar-bridge` | D1 `calendar-bridge`, Google- en Microsoft OAuth secrets | afzonderlijke synchronisatiedienst |

## 8. Vastgestelde aandachtspunten en afwijkingen

1. **Live Worker-binding versus Wrangler-configuratie:** `sapoov-dashboard/wrangler.toml` vermeldt D1 `sapoov-central-identity`, maar de live Worker `sapoov` heeft een D1-binding `DB` naar `richtpunt-examenmaker`. Dit kan bewust zijn voor de huidige Worker-rol, maar de configuratie wijkt af en moet verklaard/geharmoniseerd worden vóór een Worker-deployment.
2. **Werkplekreservatie:** de actieve route wijst naar `sapoov-werkplekreservatie-frontend`, maar bij inspectie werden geen bindings aangetroffen. De oudere D1 en de centrale `wp_*`-tabellen bestaan naast elkaar. Bevestig welke backend de productieaanvragen werkelijk verwerkt.
3. **Professionalisering:** de frontend-worker heeft geen bindings; de API-route wijst naar `sapoov-identity-api`. Er bestaat daarnaast een oudere D1 `richtpunt-professionalisering`. Bevestig dat productie volledig de centrale tabellen gebruikt.
4. **Schoolreglementen:** Pages gebruikt `feature/central-sapoov-roles`, terwijl README `main` noemt.
5. **Pages-deployments:** op het controlemoment waren de recente deployments van dashboard, aanmelden, Beleidskompas en bestelplatform nog respectievelijk in initialisatie/wachtrij. Dat is geen bevestiging van een geslaagde publicatie.
6. **Centrale scopes:** de centrale API/documentatie beschrijft de veilige scope, maar de documentatie stelt uitdrukkelijk dat niet alle bestaande applicaties hun volledige lees-, schrijf-, export- en downloadqueries al op die scope toepassen. Behandel een app niet als volledig centraal scope-beveiligd zonder rechtstreekse API- en databasetests.

## 9. Veilig wijzigings- en controleprotocol

Voor elke volgende SAPOOV-taak:
1. Bepaal eerst of het verzoek over productie of beta gaat. Productie is `www.sapoov.be`; beta blijft gepauzeerd.
2. Identificeer de juiste Pages-project/Worker-route en de bijbehorende repository, map en productiebranch.
3. Lees de bestaande code, README, Wrangler-configuratie, D1-migraties en live Cloudflare-bindings vóór wijzigingen.
4. Controleer welke andere Pages-projecten door dezelfde monorepo-branch en path-includes worden geraakt.
5. Behoud bestaande gegevens. Geen D1-, R2-, KV-, Worker- of Pages-resource verwijderen zonder expliciete opdracht en gecontroleerde migratie-/back-upstrategie.
6. Voer gerichte tests uit en controleer server-side authenticatie, autorisatie en organisatiegegevensscope.
7. Controleer de Cloudflare-deployment tot de eindstatus werkelijk `success` is. `queued`, `initialize` of `active` tijdens een tussenfase betekent niet dat publicatie voltooid is.
8. Rapporteer welke bestanden, resources en deployments effectief gewijzigd zijn en welke punten nog onzeker zijn.

## 10. Grenzen van deze inventaris

Dit register is een technische momentopname op 2 december 2026, gebaseerd op GitHub-bestanden, Cloudflare Pages-projecten, Worker-routes, live Worker-bindings en D1-schema-inventaris. Het bevat geen geheime waarden. Het bewijst niet dat elke route end-to-end functioneel is. Voor routes zonder duidelijke binding, legacy-databases en apps met onvolledige documentatie is een gerichte runtime-/acceptatietest nodig.


## Technische foutmonitoring (2 december 2026)

- Workers: `sapoov-logging` (centrale D1-ingestie en beheerders-API) en `sapoov-logging-ui` (beheerdersinterface).
- Beheerdersinterface: `https://sapoov.be/technisch-logboek` (Cloudflare Access-host).
- Centrale D1-tabellen: `sapoov_technical_logs`, `sapoov_log_alert_state`, `sapoov_log_ingest_limits`.
- Migraties: `0015_technical_logging.sql`, `0016_logging_ingest_rate_limit.sql`.
- Cloudflare Observability is ingeschakeld op 14 actieve productie-Workers en beide logging-Workers. Beta is uitgesloten.
- Tail Workers zijn niet ingezet: Cloudflare documenteert die voor Workers Paid/Enterprise; SAPOOV gebruikt Free.
- Details: `docs/SAPOOV-LOGGING-ARCHITECTUUR.md`.
