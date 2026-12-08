/** Server-safe theme constants (no "use client"): layout.tsx injects the script into <head>. */
export const THEME_KEY = "boardora-theme";

/**
 * Runs inline in <head> before first paint so a stored dark theme never flashes light.
 * Keep it ES5 and tiny: it is injected as a string. Default stays light.
 */
export const THEME_INIT_SCRIPT =
  "try{var t=localStorage.getItem('" +
  THEME_KEY +
  "');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}";
