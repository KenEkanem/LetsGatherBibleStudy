/**
 * Cross-site form protection. A form posted from another website is refused, so a page elsewhere
 * cannot make a signed-in admin's browser change the site.
 *
 * Astro's own check compares the form's origin with the address it rebuilds from the proxy's
 * X-Forwarded-* headers. HCode's edge does not say the visitor came over HTTPS, so that address
 * starts with http:// and every form was refused. This accepts a form when its origin is the
 * site's public address (SITE_URL), or has the same host the browser sent the form to (the Host
 * header, which a page on another site cannot change). The scheme is not compared, as the app
 * cannot see it behind the proxy.
 */
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// The content types a plain HTML form can send. Others (such as JSON) need the browser to ask first.
const FORM_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];

export function isCrossSiteForm(request: Request, siteOrigin?: string): boolean {
  if (!UNSAFE_METHODS.has(request.method)) return false;
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
  if (!FORM_TYPES.includes(type)) return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  if (origin === siteOrigin) return false;
  if (!URL.canParse(origin)) return true;
  const host = request.headers.get('host')?.toLowerCase();
  return !host || new URL(origin).host !== host;
}
