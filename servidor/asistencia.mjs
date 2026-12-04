const origin = 'https://alexgarci.github.io';
const objectName = 'asistencia.json';
const limits = {Rojo:12, Amarillo:51, Verde:124};

function validId(id) {
  const match = /^(Rojo|Amarillo|Verde)-([1-9][0-9]{0,2})$/.exec(id);
  return match && Number(match[2]) <= limits[match[1]];
}

export default {
  async fetch(request, env) {
    const headers = {
      'Access-Control-Allow-Origin':origin,
      'Access-Control-Allow-Headers':'Content-Type',
      'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
      'Cache-Control':'no-store'
    };
    const json = (body, status = 200) => Response.json(body,{status,headers});
    if (new URL(request.url).pathname !== '/asistencia') return json({error:'ruta'},404);
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
    if (request.method !== 'GET' && request.method !== 'POST') return json({error:'método'},405);
    let change;
    if (request.method === 'POST') {
      try { change = JSON.parse((await request.text()).slice(0,512)); }
      catch { return json({error:'formato'},400); }
      if (!change || !Number.isSafeInteger(change.round) ||
          (change.reset !== true && (!validId(change.id) || typeof change.present !== 'boolean'))) {
        return json({error:'datos'},400);
      }
    }
    for (let attempt = 0; attempt < 8; attempt++) {
      const object = await env.BUCKET.get(objectName);
      const state = object ? await object.json() : {round:0, arrivals:{}};
      if (!change) return json(state);
      if (change.round !== state.round) return json(state,409);
      if (change.reset) {
        state.round++;
        state.arrivals = {};
      } else if (change.present) {
        state.arrivals[change.id] ??= new Date().toISOString();
      } else {
        delete state.arrivals[change.id];
      }
      const onlyIf = new Headers(object ? {'If-Match':object.httpEtag} : {'If-None-Match':'*'});
      const saved = await env.BUCKET.put(objectName,JSON.stringify(state),{onlyIf});
      if (saved) return json(state);
    }
    return json({error:'intenta de nuevo'},503);
  }
};
