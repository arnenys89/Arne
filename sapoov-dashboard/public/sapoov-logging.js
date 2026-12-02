(() => {
  if (window.__sapoovLoggingInstalled) return;
  window.__sapoovLoggingInstalled = true;
  const appByPath = {
    "/": "dashboard", "/bestelplatform": "bestelplatform",
    "/professionalisering": "professionalisering", "/activiteitenplatform": "activiteitenplatform",
    "/examenmaker": "examenmaker", "/werkplekreservatie": "werkplekreservatie",
    "/doelennetwerk": "doelennetwerk", "/beleidskompas": "beleidskompas",
    "/schoolwerkplan": "schoolwerkplan", "/schoolreglementen": "schoolreglementen"
  };
  const path = location.pathname.split("/").slice(0, 2).join("/") || "/";
  const hostApp = location.hostname.startsWith("professionalisering.") ? "professionalisering" : location.hostname.startsWith("aanmelden.") ? "aanmelden" : "";\n  const applicationId = document.documentElement.dataset.sapoovApp || hostApp || appByPath[path] || "dashboard";
  const send = (severity, category, message, stack, context = {}) => {
    try {
      const event = {
        severity, category, applicationId, source: "browser",
        message: String(message || "Onbekende fout").slice(0, 1800),
        stack: String(stack || "").slice(0, 6500),
        route: location.pathname,
        correlationId: crypto.randomUUID(),
        context: { page: location.pathname, userAgent: navigator.userAgent, ...context }
      };
      fetch("/api/logging/ingest", {
        method: "POST", credentials: "same-origin", keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ events: [event] })
      }).catch(() => {});
    } catch (_) {}
  };
  window.addEventListener("error", event => send("error", "frontend",
    event.message || "JavaScript-fout", event.error && event.error.stack,
    { filename: event.filename, line: event.lineno, column: event.colno }));
  window.addEventListener("unhandledrejection", event => send("error", "frontend",
    event.reason && event.reason.message || String(event.reason || "Unhandled promise rejection"),
    event.reason && event.reason.stack));
  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const started = performance.now();
    return originalFetch.apply(this, args).then(response => {
      const requestUrl = String(args[0] && args[0].url || args[0] || "");
      if (response.status >= 400 && !requestUrl.includes("/api/logging/")) {
        send(response.status >= 500 ? "error" : "warning", "network",
          "HTTP " + response.status + " bij " + requestUrl.split("?")[0], "",
          { httpStatus: response.status, durationMs: Math.round(performance.now() - started) });
      }
      return response;
    }, error => {
      const requestUrl = String(args[0] && args[0].url || args[0] || "");
      if (!requestUrl.includes("/api/logging/")) send("error", "network",
        "Netwerkverzoek mislukt: " + requestUrl.split("?")[0], error && error.stack,
        { durationMs: Math.round(performance.now() - started) });
      throw error;
    });
  };
  window.addEventListener("pagehide", () => {
    const nav = performance.getEntriesByType("navigation")[0];
    if (nav && nav.duration > 5000) send("warning", "performance",
      "Trage paginalaadduur", "", { durationMs: Math.round(nav.duration) });
  });
})();