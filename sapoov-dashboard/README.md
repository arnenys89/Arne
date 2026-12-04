# SAPOOV — centraal dashboard en centraal gebruikersbeheer

## Doel
SAPOOV is de centrale bron voor gebruikers, applicatierollen en rechten van alle gekoppelde POOV-websites. Iedere toepassing heeft haar eigen rollen en rechtensleutels. Een gebruiker kan dus bijvoorbeeld Aankoper zijn in het Bestelplatform en Teamleider in Werkplekreservatie.

## Beheermodel
- De enige superadministrator is `arne.nys@gmail.com`.
- Alleen dit account krijgt toegang tot de werkruimte **Gebruikersbeheer** en kan gebruikersrollen, rechtensleutels en toepassingskoppelingen wijzigen.
- Andere gebruikers kunnen zich via Cloudflare Access aanmelden en verschijnen automatisch in de centrale gebruikerslijst.
- Een applicatiebeheerder binnen een afzonderlijke website krijgt hierdoor niet automatisch rechten om centraal rollen te wijzigen.
- Alle toekenningen en wijzigingen worden in de auditlog geregistreerd.

## Rollen en rechten
Rollen zijn toepassingsspecifiek. De startmigratie voorziet onder meer:
- Bestelplatform: Personeelslid, Aankoper, Administrator.
- Professionalisering: Personeelslid, Directie, TAC/TA, Econoom, Personeelsverantwoordelijke, Administrator.
- Werkplekreservatie: Medewerker, Teamleider, Administrator.
- Activiteitenplatform: Aanvrager, Beoordelaar, Administrator.
- Schoolreglementen: Beheerder, Lezer.
- Calendar Bridge: Gebruiker, Administrator.

Via de SAPOOV-werkruimte kunnen bijkomende rollen worden gemaakt en bestaande rollen worden aangepast of verwijderd. Rechtensleutels zijn applicatiespecifieke strings, bijvoorbeeld `orders.approve`, `personnel.read_all` of `reservations.manage_team`. De websites moeten deze sleutels server-side controleren. De sleutel `*` staat voor volledige toegang binnen die ene toepassing.

## Centrale API voor gekoppelde websites
De centrale API valideert de Cloudflare Access JWT zelf. Een website mag dus nooit een rol of e-mailadres vertrouwen dat enkel vanuit browser-JavaScript of een vrij invulbaar requestveld wordt meegestuurd.

Endpoint:
`GET https://<SAPOOV-WORKER>/api/access/<application-id>`

De website stuurt de originele header `cf-access-jwt-assertion` server-side door naar dit endpoint. Voorbeeld voor een Cloudflare Worker:

```js
const assertion = request.headers.get("cf-access-jwt-assertion");
const response = await fetch(
  "https://<SAPOOV-WORKER>/api/access/bestelplatform",
  { headers: { "cf-access-jwt-assertion": assertion } }
);
if (!response.ok) return new Response("Geen toegang", { status: 403 });
const access = await response.json();
// access.authorized, access.roles[].name en access.roles[].permissions
// Controleer de vereiste permission op de server, nooit enkel in de frontend.
const allowed = access.roles.some(role =>
  role.permissions.includes("*") || role.permissions.includes("orders.approve")
);
if (!allowed) return new Response("Onvoldoende rechten", { status: 403 });
```

## Configuratie vóór koppeling
1. Maak een Cloudflare D1-database aan met de naam `sapoov-db`.
2. Vul het database-ID in `wrangler.toml`.
3. Stel `CF_ACCESS_TEAM_DOMAIN` in op de Cloudflare Zero Trust-teamdomeinnaam.
4. Stel `CF_ACCESS_AUD` in als komma-gescheiden lijst van de Access-audience tags van alle gekoppelde websites. De centrale API accepteert alleen JWT's met een audience uit deze lijst.
5. Stel `SUPERADMIN_EMAILS` uitsluitend in op `arne.nys@gmail.com`.
6. Voer de D1-migraties uit.
7. Vul voor elke website in de SAPOOV-werkruimte de eigen Access-audience tag in. Die moet overeenkomen met de audience die de centrale API in de JWT ontvangt.

## Migratie van bestaande websites
De centrale gebruikers- en rollenwerkruimte en API zijn voorbereid. Een website is pas werkelijk centraal gekoppeld nadat haar eigen backend de API raadpleegt en haar lokale rolcontrole vervangt door de centrale rol- en permissioncontrole. Dat moet per toepassing worden getest, met behoud van bestaande gebruikersgegevens en functionele rechten. Tot die migratie blijft de bestaande lokale rechtencontrole van die website leidend.


## Hiërarchische organisatie- en gegevensrechten

De organisatieboom is Koepel → Schoolbestuur → School → Locatie/vestigingsplaats. Iedere gebruiker krijgt eerst een globale organisatiebinding via het paneel **Organisatiebinding van gebruiker**. Die binding bepaalt het maximale organisatiebereik voor alle toepassingen. Een schoolgebruiker kan de bovenliggende besturen/koepel en de eigen vestigingsplaatsen openen, maar ziet nooit andere scholen. Een bestuursbinding omvat alle scholen onder dat bestuur; een koepelbinding omvat alle besturen onder die koepel. De afzonderlijke toepassingsscope en rol worden steeds met de globale organisatiebinding doorsneden en kunnen die nooit verruimen. De superadmin heeft volledig bereik.

**Belangrijk bij de overgang:** migratie 0006 heeft historische scopes naar het schoolbestuursniveau gekopieerd. Omdat die oude toekenningen geen betrouwbare schoolbinding bevatten, markeert migratie 0008 deze als niet bevestigd. De superadmin moet de globale organisatiebinding van elke gebruiker expliciet instellen en daarna de juiste toepassingsscope en rollen opnieuw aanvinken in de rechtenmatrix. Een nieuwe toekenning wordt als bevestigd opgeslagen.

Voor Datawijsheid worden ruwe brongegevens server-side gefilterd op officiële instellingsnummers. De superadmin beheert deze koppelingen in Gebruikersbeheer → Officiële instellingsnummers koppelen. Zonder gevalideerde mapping of herkenbare bronkolom wordt de aanvraag geweigerd; ongefilterde data wordt niet teruggegeven.

Zie [ORGANISATIERECHTEN-EN-DATAAFSCHERMING.md](./ORGANISATIERECHTEN-EN-DATAAFSCHERMING.md) voor de volledige regels, voorbeelden en acceptatiechecklist.


## Aansluiten van bestaande toepassingen op de gegevensscope

De centrale API geeft per request de effectieve `dataScopeUnitIds` terug. Elke gekoppelde toepassing moet die lijst server-side gebruiken in alle lees-, schrijf-, export- en downloadqueries. Alleen het tonen of verbergen van schoolkeuzes in de browser volstaat niet. Zie [INTEGRATIE-SCOPES-APPLICATIES.md](./INTEGRATIE-SCOPES-APPLICATIES.md) voor de Worker-integratie, querypatronen en acceptatietests. Datawijsheid past deze afscherming al toe; de overige bestaande toepassingen moeten nog afzonderlijk op hun eigen databank en Worker worden aangesloten.


## Datawijsheid publicatie en organisatiebinding

De Pages Function `functions/api/[[path]].js` voert dezelfde Worker-handler uit als `src/index.js`. Daardoor lopen ook de Datawijsheid-API's via de centrale server-side authenticatie en gegevensscope; de browser kan de API niet omzeilen.

Migratie `0011_bootstrap_richtpunt_memberships.sql` zet de bestaande actieve accounts met het domein `richtpuntninovezottegem.be` op de organisatie-eenheid **Richtpunt campus Ninove-Zottegem**. Hun oude bestuursbrede toepassings- en roltoekenningen worden naar de schoolscope verplaatst en expliciet bevestigd. Het oude `ptiz.be`-account wordt niet automatisch gekoppeld; het krijgt daardoor geen toegang via het nieuwe membershipmodel. De migratie registreert de bootstrap in de auditlog.

De bootstrap gebruikt uitsluitend het bestaande schooldomein als herleidbare bron voor de 100 actieve accounts. Andere domeinen worden niet automatisch toegewezen. Nieuwe accounts moeten via het centrale gebruikersbeheer aan een school, bestuur of koepel worden gekoppeld.


### Geïsoleerde preview voor Datawijsheid

De releasekandidaat staat op `release/datawijsheid-preview` en wordt als Pages-preview gepubliceerd op:

`https://release-datawijsheid-preview.sapoov-dashboard.pages.dev`

Deze preview gebruikt de afzonderlijke EU-D1-database `sapoov-central-identity-preview`, waarin de bestaande organisatiecatalogus behouden blijft en de compatibiliteitstabellen voor het Datawijsheid-rechtenmodel zijn toegevoegd. De preview heeft een eigen Cloudflare Access-app en gebruikt uitsluitend het Richtpunt-domein. De productie-D1-database wordt niet door previewdeployments gewijzigd.
