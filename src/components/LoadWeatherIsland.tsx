---
// Este componente solo se renderiza en el servidor pero no emite HTML
// Solo garantiza que el script de weather-island se carga
export interface Props {}
---

<script>
  // Este script se ejecuta solo en el servidor durante build
  // No hace nada, pero Astro lo procesa correctamente
  if (typeof window !== 'undefined') {
    // Cliente solo
  }
</script>
