(async () => {
  // The blog only owns its root registration. Never evict offline sub-apps.
  const blog = new URL('/', location.origin).href;
  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter((registration) => registration.scope === blog)
      .map((registration) => registration.unregister()));
  }

  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('blog:'))
      .map((key) => caches.delete(key)));
  }
})();
