/* A trigger button with a floating panel. Closes on Escape, outside click or link use. */
Creadix.popover = function popover({ trigger, label, content }) {
  const { h } = Creadix;
  const panel = h("div", { class: "popover__panel", role: "group", "aria-label": label, hidden: true }, (Array.isArray(content) ? content : [content]).filter(Boolean));
  const wrap = h("div", { class: "popover" }, trigger, panel);

  function setOpen(open, returnFocus) {
    panel.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (returnFocus) trigger.focus();
  }

  setOpen(false);
  trigger.addEventListener("click", () => setOpen(panel.hidden));
  panel.addEventListener("click", (event) => { if (event.target.closest("a, button")) setOpen(false); });
  wrap.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) { event.stopPropagation(); setOpen(false, true); }
  });
  wrap.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !wrap.contains(event.relatedTarget)) setOpen(false);
  });
  document.addEventListener("pointerdown", (event) => { if (!wrap.contains(event.target)) setOpen(false); });
  return wrap;
};
