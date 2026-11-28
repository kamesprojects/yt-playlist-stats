/**
 * One global tooltip. Any element with a `data-tip` attribute shows it on hover.
 * Help icons (`.help-wrap` with a `.help` button) open on hover via CSS and toggle on click/tap here.
 * The attribute holds trusted HTML built by the views (user text must be escaped twice:
 * once for the attribute, once for the HTML it becomes).
 */

import { $ } from "./dom.js";

const OFFSET = 14;
const MARGIN = 8;

export function initTooltip() {
  const tip = $("#tip");

  document.addEventListener("mouseover", (event) => {
    const target = event.target.closest?.("[data-tip]");
    tip.hidden = !target;
    if (target) tip.innerHTML = target.dataset.tip;
  });

  document.addEventListener("mousemove", (event) => {
    if (tip.hidden) return;
    const box = tip.getBoundingClientRect();
    const x = event.clientX + OFFSET + box.width > innerWidth - MARGIN ? event.clientX - box.width - OFFSET : event.clientX + OFFSET;
    const y = event.clientY + OFFSET + box.height > innerHeight - MARGIN ? event.clientY - box.height - OFFSET : event.clientY + OFFSET;
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  });

  document.addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });

  const closeHelp = (except) => document.querySelectorAll(".help-wrap.open").forEach((wrap) => {
    if (wrap === except) return;
    wrap.classList.remove("open");
    wrap.querySelector(".help").setAttribute("aria-expanded", "false");
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest(".help");
    const wrap = button?.closest(".help-wrap");
    closeHelp(wrap);
    if (!wrap) return;
    const open = wrap.classList.toggle("open");
    button.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeHelp(); });
}
