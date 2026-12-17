/// <reference types="astro/client" />

interface Window {
  /** Lights the icon in the browser tab; '' goes back to the time of day. Set in Page.astro. */
  lightTab?: (light: import('./lib/light').Light | '') => void;
}
