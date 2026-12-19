(async () => {
  // This subsite deliberately keeps its own offline cache.
  const trip = new URL('/hokkaido/', location.origin).href;
  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter((registration) => registration.scope !== trip)
      .map((registration) => registration.unregister()));
  }

  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => !key.startsWith('north-trip:' + trip + '|'))
      .map((key) => caches.delete(key)));
  }
})();
