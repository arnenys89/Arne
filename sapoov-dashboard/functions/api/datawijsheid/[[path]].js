import identityWorker from "../../../src/index.js";

export async function onRequest({ request, env }) {
  return identityWorker.fetch(request, env);
}
