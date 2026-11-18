export function getApiBase() {
  // In production builds (Vercel, Docker, etc.), always route through the relative /api/v1 proxy.
  // This completely eliminates Mixed Content and CORS errors, and guarantees no hardcoded IP in the bundle.
  if (import.meta.env.PROD) {
    return '/api/v1';
  }

  // Local development fallback
  const envUrl = (import.meta.env.VITE_API_URL || '').trim();
  return (envUrl || 'http://localhost:8000/api/v1').replace(/\/+$/, '');
}

export const API_BASE_URL = getApiBase();

export function requireApiBaseUrl() {
  const base = getApiBase();
  if (!base) {
    throw new Error("Set VITE_API_URL to the deployed public API base URL ending in /api/v1.");
  }

  if (import.meta.env.PROD && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(base)) {
    throw new Error("VITE_API_URL points to localhost in a production build. Set it to the deployed public API URL.");
  }

  return base;
}

