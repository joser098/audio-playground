import { createRemoteJWKSet, jwtVerify } from 'jose';

// Access entrega el contexto verificado en Workers recientes. Si no está disponible,
// se comprueba la firma del token contra la organización y la aplicación configuradas.
let jwks;
async function authorizedIdentity(request, env, ctx) {
  if (ctx.access) return ctx.access.getIdentity();
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !env.ISSUER || !env.AUDIENCE) return null;
  jwks ??= createRemoteJWKSet(new URL('/cdn-cgi/access/certs', env.ISSUER));
  const { payload } = await jwtVerify(token, jwks, {
    issuer: env.ISSUER,
    audience: env.AUDIENCE,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'email'],
  });
  return payload;
}
const common = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};
function denied(status = 403) {
  return new Response('Se requiere una cuenta autorizada para usar el multitrack.', { status, headers: common });
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.protocol !== 'https:' || !env.ALLOWED_EMAILS) return denied();
    const identity = await authorizedIdentity(request, env, ctx).catch(() => null);
    const email = identity?.email?.trim().toLowerCase();
    if (!email || !env.ALLOWED_EMAILS.split(',').some((item) => item.trim().toLowerCase() === email)) return denied();
    const path = url.pathname;
    if (path === '/monitores') return Response.redirect(url.origin + '/#/mon', 302);
    if (path.startsWith('/multitrack/')) {
      if (
        url.search ||
        request.headers.get('X-Audio-Lab') !== 'playback' ||
        request.headers.get('Sec-Fetch-Site') !== 'same-origin' ||
        request.headers.get('Sec-Fetch-Dest') !== 'empty' ||
        request.headers.has('Range')
      )
        return denied();
      const file = path.slice('/multitrack/'.length);
      const index = /^(0|[1-9]\d{0,2})\.bin$/.exec(file);
      const manifest = file === 'manifest.json';
      if (!manifest && (!index || Number(index[1]) > 453)) return denied(404);
      const { success } = await env.AUDIO_LIMIT.limit({ key: identity.user_uuid || identity.sub || email });
      if (!success)
        return new Response('Esperá un minuto y volvé a intentar.', {
          status: 429,
          headers: { ...common, 'Retry-After': '60' },
        });
      const obj = await env.SESSION.get('v1/' + file);
      if (!obj) return denied(404);
      return new Response(obj.body, {
        headers: { ...common, 'Content-Type': manifest ? 'application/json' : 'application/octet-stream' },
      });
    }

    // Servir únicamente el cliente publicado. No reenviar cookies, datos de Access ni parámetros a Vercel.
    if (path !== '/' && !/^\/assets\/[\w-]+\.(?:css|js)$/.test(path)) return denied(404);
    const asset = await fetch(env.APP_ORIGIN + path, { redirect: 'manual' });
    if (!asset.ok) return denied(502);
    return new Response(asset.body, {
      headers: {
        ...common,
        'Content-Type': asset.headers.get('Content-Type') ?? 'application/octet-stream',
        'Content-Security-Policy':
          "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      },
    });
  },
};
