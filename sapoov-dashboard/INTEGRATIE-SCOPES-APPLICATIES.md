# Centrale organisatie-scope toepassen in gekoppelde toepassingen

## Doel

De centrale SAPOV-API berekent de effectieve scope. Elke gekoppelde toepassing moet die scope server-side toepassen op alle eigen gegevens. Een keuzelijst in de browser is geen beveiligingsmaatregel.

De API-response van `GET /api/access/{application-id}?organizationUnitId=...` bevat:
- `organizationUnit`: geselecteerde context;
- `scopeRoots`: de effectieve gegevenswortels;
- `dataScopeUnitIds`: de volledige set toegestane organisatie-eenheden;
- `roles[].permissions`: toepassingsspecifieke rechten.

De centrale API combineert:
1. globale gebruiker-organisatiebinding;
2. toepassingstoegang;
3. bevestigde roltoewijzing.

Een toepassingsscope kan de globale organisatiebinding nooit verruimen.

## Verplicht server-side patroon

Voor elke request naar een beveiligde toepassing:
1. valideer de Cloudflare Access JWT aan de serverkant;
2. stuur de originele `cf-access-jwt-assertion` door naar de centrale SAPOV-API;
3. geef de geselecteerde organisatiecontext mee;
4. weiger de aanvraag als de centrale API geen `authorized: true` teruggeeft;
5. controleer de vereiste permission;
6. gebruik `dataScopeUnitIds` in elke databasequery;
7. gebruik dezelfde scope bij aanmaken, wijzigen, exporteren, downloaden en achtergrondtaken.

Voorbeeld voor een Cloudflare Worker:

```js
async function getSapoovAccess(request, env, organizationUnitId) {
  const assertion = request.headers.get("cf-access-jwt-assertion");
  if (!assertion) return { error: "Aanmelden via SAPOV is vereist." };

  const url = new URL(
    `/api/access/${env.SAPOOV_APPLICATION_ID}`,
    env.SAPOOV_CENTRAL_API
  );
  if (organizationUnitId) {
    url.searchParams.set("organizationUnitId", organizationUnitId);
  }

  const response = await fetch(url, {
    headers: { "cf-access-jwt-assertion": assertion },
    cache: "no-store"
  });
  if (!response.ok) return { error: "Geen centrale toegang.", status: response.status };

  const access = await response.json();
  if (!access.authorized || !Array.isArray(access.dataScopeUnitIds) ||
      access.dataScopeUnitIds.length === 0) {
    return { error: "Geen geldig gegevensbereik." };
  }
  return { access };
}

function hasPermission(access, permission) {
  return access.roles?.some(role =>
    role.permissions?.includes("*") || role.permissions?.includes(permission)
  ) ?? false;
}
```

## D1-query's afschermen

Gebruik nooit enkel de geselecteerde `organizationUnitId`. Gebruik de volledige server-side `dataScopeUnitIds` uit de centrale API.

```js
const rows = await env.DB.prepare(`
  SELECT *
  FROM school_data
  WHERE organization_unit_id IN (SELECT value FROM json_each(?))
`).bind(JSON.stringify(access.dataScopeUnitIds)).all();
```

Voor writes:
- valideer dat de doel-`organization_unit_id` in `dataScopeUnitIds` zit;
- controleer de vereiste permission;
- gebruik nooit een organisatie-ID die alleen door de browser wordt meegestuurd;
- bij imports en bulkacties moet elke rij worden gecontroleerd.

Voorbeeld:
```js
if (!access.dataScopeUnitIds.includes(body.organizationUnitId)) {
  return new Response("Buiten je organisatiebereik.", { status: 403 });
}
if (!hasPermission(access, "orders.approve")) {
  return new Response("Onvoldoende rechten.", { status: 403 });
}
```

## Bestaande databanken

Elke toepassing met school-, personeels-, bestelling-, reservatie-, activiteit- of beleidsgegevens moet een organisatiekoppeling hebben:
- `organization_unit_id` op de rij, of
- een betrouwbare relatie naar een record met `organization_unit_id`.

Als de toepassing alleen een schoolnummer opslaat, is een gecontroleerde mapping naar SAPOV-organisatie-eenheden nodig. Historische rijen zonder betrouwbare organisatiekoppeling mogen niet standaard zichtbaar blijven. Backfill en validatie zijn verplicht vóór de centrale scope actief wordt.

## Acceptatietests per toepassing

Gebruik minstens vier testaccounts:
- medewerker verbonden aan School A;
- medewerker verbonden aan School B;
- gebruiker verbonden aan Bestuur Oost;
- superadmin.

Verifieer:
1. School A ziet School A en haar campussen.
2. School A kan Bestuur Oost en de koepel openen, maar ziet daar geen gegevens van School B.
3. School A krijgt 403 bij directe API-aanroepen voor School B.
4. Bestuur Oost ziet alle scholen onder Bestuur Oost, maar niet onder Bestuur West.
5. Koepel ziet alle besturen en scholen binnen die koepel.
6. Een app-toegang op bestuursniveau verruimt een schoolbinding niet.
7. Een rol op een zusterschool wordt niet overgeërfd.
8. CSV-export, downloads, achtergrondtaken en mutaties respecteren dezelfde scope.
9. Superadmin ziet alles.
10. Onbekende of ontbrekende organisatie-ID's leiden tot weigering, niet tot onbeperkte toegang.

## Integratiestatus

De centrale SAPOV-API levert de effectieve scope en de Datawijsheid-backend past die scope server-side toe. De overige bestaande toepassingen moeten afzonderlijk op hun eigen databank en Worker worden aangesloten. Tot die migratie mag een toepassing niet worden beschouwd als volledig centraal scope-beveiligd, ook al toont het centrale dashboard de correcte context.
