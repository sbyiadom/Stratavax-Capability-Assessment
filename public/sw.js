// public/sw.js
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Only intercept GET requests for static assets (images, fonts, CSS)
  // NEVER intercept API calls (like /api/supervisor/...), or the app will break.
  if (event.request.method !== 'GET' || event.request.url.includes('/api/')) {
    return; 
  }

  event.respondWith(
    fetch(event.request).catch((error) => {
      console.warn('Fetch failed, returning offline fallback for:', event.request.url, error);
      // If the network fails, just let the request fail instead of returning undefined
      return new Response('Network error occurred', { status: 408, headers: { 'Content-Type': 'text/plain' } });
    })
  );
});
