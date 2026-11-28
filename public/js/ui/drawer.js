/**
 * Phone header menu: the hamburger opens the header actions as a drawer from the right (styled after the
 * shadcn/ui Sheet). On wider screens the same element is the inline action bar, so nothing is duplicated.
 */

import { $ } from "./dom.js";

const PHONE = matchMedia("(max-width: 560px)");

function setOpen(open) {
  const drawer = $("#drawer");
  drawer.classList.toggle("open", open);
  $("#drawerScrim").hidden = !open;
  $("#menuBtn").setAttribute("aria-expanded", String(open));
  document.body.style.overflow = open ? "hidden" : "";
  if (open) $("#drawerClose").focus();
}

/** Keep Tab / Shift+Tab inside the open drawer. @param {KeyboardEvent} event */
function trapFocus(event) {
  const items = [...$("#drawer").querySelectorAll("button, a, input, select")].filter((el) => !el.disabled && el.offsetParent !== null);
  const first = items[0], last = items.at(-1);
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

function close() {
  if (!$("#drawer").classList.contains("open")) return;
  setOpen(false);
  $("#menuBtn").focus();
}

export function initDrawer() {
  $("#menuBtn").addEventListener("click", () => setOpen(true));
  $("#drawerClose").addEventListener("click", close);
  $("#drawerScrim").addEventListener("click", close);
  document.addEventListener("keydown", (event) => {
    if (!$("#drawer").classList.contains("open")) return;
    if (event.key === "Escape") close();
    if (event.key === "Tab") trapFocus(event);
  });
  // Actions that leave the current view close the drawer; View and the theme switch keep it open.
  $("#drawer").addEventListener("click", (event) => { if (event.target.closest("[data-closes-drawer]")) close(); });
  PHONE.addEventListener("change", () => { if (!PHONE.matches) setOpen(false); });
}
