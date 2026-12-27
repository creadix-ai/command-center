/* A form in a dialog. onSave(values) returns { errors } to keep it open, or
   anything else to close it.
   Field types: text, email, tel, url, date, money, textarea, select, checks */
Creadix.formDialog = function formDialog({ title, intro, fields, values = {}, submitLabel, onSave }) {
  const { h, ui, utils } = Creadix;
  const form = h("form", { class: "form", novalidate: true });
  const dialog = h("dialog", { class: "dialog", "aria-label": title }, form);
  let dirty = false;

  const amount = (text) => Number(text.replace(/,\d*$/, "").replace(/\D/g, "")) || null;

  function read() {
    const data = new FormData(form);
    return Object.fromEntries(fields.map(({ name, type }) => {
      if (type === "checks") return [name, data.getAll(name)];
      const text = (data.get(name) || "").trim();
      return [name, type === "money" ? amount(text) : text || null];
    }));
  }

  function control(field, current, error) {
    const { name, type, wide, ...rest } = field;
    const value = current[name];
    if (type === "checks") return h("div", { class: "form__wide" }, ui.checks({ name, values: value || [], ...rest }));
    const money = type === "money";
    const node = ui.field({ name, error, ...rest, type: money ? "text" : type, value: money && value ? utils.formatRupiah(value) : value || "", inputmode: money ? "numeric" : null, autocomplete: "off" });
    if (money) node.querySelector("input").addEventListener("blur", (event) => { const number = amount(event.target.value); event.target.value = number ? utils.formatRupiah(number) : ""; });
    return h("div", { class: wide ? "form__wide" : "" }, node);
  }

  function paint(current, errors = {}, message) {
    form.replaceChildren(
      h("div", { class: "dialog__head" }, h("h2", null, title), ui.iconButton({ label: "Close", iconName: "close", onClick: () => leave() })),
      h("div", { class: "dialog__body" },
        intro && h("p", { class: "form__intro" }, intro),
        h("div", { class: "form__grid" }, fields.map((field) => control(field, current, errors[field.name])))),
      h("div", { class: "dialog__foot" },
        h("p", { class: "form__message", role: "alert" }, message || ""),
        ui.button({ label: "Cancel", variant: "secondary", onClick: () => dialog.close() }),
        ui.button({ label: submitLabel, variant: "primary", onClick: submit })));
  }

  /* Leaving by accident should not lose typed text */
  function leave() {
    if (!dirty) return dialog.close();
    form.querySelector(".form__message").textContent = "You have unsaved changes. Save them, or choose Cancel to discard them.";
  }

  form.addEventListener("input", () => { dirty = true; });
  /* Saved with a click handler, not browser form submission, which some previews block */
  function submit() {
    const current = read();
    const result = onSave(current) || {};
    if (!result.errors) return dialog.close();
    paint(current, result.errors, "Check the marked fields.");
    form.querySelector('[aria-invalid="true"]')?.focus();
  }
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches("input:not([type=checkbox])")) { event.preventDefault(); submit(); }
  });
  /* Browsers may close a dialog on a repeated Escape without asking, so handle the key itself */
  dialog.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); leave(); } });
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); leave(); });
  dialog.addEventListener("close", () => dialog.remove());

  paint(values);
  document.body.append(dialog);
  dialog.showModal();
  form.querySelector(".form__grid input, .form__grid select, .form__grid textarea")?.focus();
};

/* A yes or no question before something that is hard to undo */
Creadix.confirmDialog = function confirmDialog({ title, text, confirmLabel, onConfirm }) {
  const { h, ui } = Creadix;
  const dialog = h("dialog", { class: "dialog dialog--small", "aria-label": title },
    h("div", { class: "dialog__head" }, h("h2", null, title)),
    h("div", { class: "dialog__body" }, h("p", null, text)),
    h("div", { class: "dialog__foot" },
      ui.button({ label: "Cancel", onClick: () => dialog.close() }),
      ui.button({ label: confirmLabel, variant: "danger", onClick: () => { dialog.close(); onConfirm(); } })));
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
};

/* Something the person must know before going on */
Creadix.messageDialog = function messageDialog({ title, text }) {
  const { h, ui } = Creadix;
  const dialog = h("dialog", { class: "dialog dialog--small", "aria-label": title },
    h("div", { class: "dialog__head" }, h("h2", null, title)),
    h("div", { class: "dialog__body" }, h("p", null, text)),
    h("div", { class: "dialog__foot" }, ui.button({ label: "OK", variant: "primary", onClick: () => dialog.close() })));
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
};
