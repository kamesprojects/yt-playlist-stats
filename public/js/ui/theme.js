/**
 * Light/dark switch in the top bar. Starts from the system preference; a click overrides it for this tab only
 * (no storage, so a reload follows the system again).
 */

import { $ } from "./dom.js";

const darkQuery = matchMedia("(prefers-color-scheme: dark)");

/** @returns {boolean} the dark theme is in effect (explicit choice first, then the system preference) */
const isDark = () => (document.documentElement.dataset.theme ?? (darkQuery.matches ? "dark" : "light")) === "dark";

/** Show the icon of the theme a click switches to: the sun while dark, the moon while light. */
function syncButton() {
  const dark = isDark();
  const button = $("#themeBtn");
  // SVG elements have no `hidden` property, so toggle the attribute itself.
  $("#themeSun").toggleAttribute("hidden", !dark);
  $("#themeMoon").toggleAttribute("hidden", dark);
  button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  $("#themeLabel").textContent = dark ? "Light mode" : "Dark mode"; // visible in the phone drawer only
  button.title = button.getAttribute("aria-label");
}

export function initTheme() {
  syncButton();
  darkQuery.addEventListener("change", syncButton);
  $("#themeBtn").addEventListener("click", () => {
    document.documentElement.dataset.theme = isDark() ? "light" : "dark";
    syncButton();
  });
}
