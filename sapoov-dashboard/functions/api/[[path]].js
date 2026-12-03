import identityWorker from "../../src/index.js";

function isDatawijsheidPage(request) {
  try {
    const referer = request.headers.get("referer");
    return Boolean(referer && new URL(referer).pathname.startsWith("/datawijsheid"));
  } catch {
    return false;
  }
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  const datawijsheidPage = isDatawijsheidPage(request);

  // The dashboard and its administration must use the same D1 identity
  // database as the Datawijsheid application registry and organization scopes.
  // Previously these requests were delegated to the legacy identity Worker,
  // which returned an outdated application catalogue and no central contexts.
  const centralIdentityApi =
    path === "/api/me" ||
    path.startsWith("/api/admin/") ||
    path.startsWith("/api/access/") ||
    path.startsWith("/api/datawijsheid/") ||
    path.startsWith("/api/internal/") ||
    path.startsWith("/api/drukkerij/") ||
    path.startsWith("/api/shortcuts") ||
    (datawijsheidPage && path === "/api/me");

  if (centralIdentityApi) {
    return identityWorker.fetch(request, context.env);
  }

  // Keep APIs for applications that have not yet migrated on the established
  // identity Worker.
  const legacyRoutes = {
    "/api/user-management/me": "/api/me",
    "/api/user-management/users": "/api/admin/users",
    "/api/user-management/applications": "/api/admin/applications",
    "/api/user-management/roles": "/api/admin/roles",
    "/api/user-management/assignments": "/api/admin/assignments",
    "/api/user-management/audit": "/api/admin/audit"
  };
  const targetPath = legacyRoutes[path] ||
    (path.startsWith("/api/professionalisering/") ||
     path.startsWith("/api/werkplekreservatie/") ? path : null);
  if (!targetPath) return new Response("Not found", { status: 404 });

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) {
    return Response.json({ error: "Cloudflare Access-aanmelding vereist." }, { status: 401 });
  }

  const headers = new Headers();
  headers.set("Cf-Access-Jwt-Assertion", token);
  const delegatedToken = request.headers.get("x-sapoov-access-jwt");
  if (delegatedToken) headers.set("x-sapoov-access-jwt", delegatedToken);
  const referer = request.headers.get("referer");
  if (referer) headers.set("referer", referer);
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

  const init = { method: request.method, headers };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  const target = "https://sapoov-identity-api.arne-nys.workers.dev" + targetPath + url.search;
  return fetch(target, init);
}
