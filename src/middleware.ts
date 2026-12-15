import { defineMiddleware } from 'astro:middleware';
import { SESSION_COOKIE, userForSession } from './lib/auth.ts';
import { isCrossSiteForm } from './lib/origin.ts';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export const onRequest = defineMiddleware(async (context, next) => {
  if (isCrossSiteForm(context.request, context.site?.origin)) {
    return new Response('Cross-site POST form submissions are forbidden', { status: 403, headers: { 'Content-Type': 'text/plain' } });
  }
  const { pathname } = context.url;
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  const needsUser = isAdmin || pathname.startsWith('/files/');
  context.locals.user = needsUser ? await userForSession(context.cookies.get(SESSION_COOKIE)?.value) : null;

  if (isAdmin && pathname !== '/admin/login' && !context.locals.user) {
    return context.redirect(`/admin/login?next=${encodeURIComponent(pathname)}`);
  }

  const response = await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
  if (isAdmin) response.headers.set('Cache-Control', 'no-store');
  return response;
});
