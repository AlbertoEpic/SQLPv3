// Weather Island loader - safe for SSR
// This runs only in browsers via type="module"

if (typeof customElements !== 'undefined') {
  if (!customElements.get('weather-island')) {
    // Load the weather-island custom element
    import('./weather-island').catch((err) => {
      console.error('Failed to load weather-island custom element:', err);
    });
  }
}
