/* Upload content calendar: choose the file, check the dates, add the tasks. */
Creadix.calendarImport = function (project) {
  const { h, ui, utils, store, calendarFile, calendarService } = Creadix;
  const { done } = Creadix.helpers;
  const leads = { 7: "1 week before posting", 14: "2 weeks before posting" };
  let lead = 7;
  const near = utils.addDays(project.startDate, 14);
  const STATES = { NEW: { label: "New", tone: "info" }, LINKS: { label: "New links", tone: "info" }, SAME: { label: "Already added", tone: "neutral" }, MOVED: { label: "Date changed", tone: "warning" }, RENAMED: { label: "Title changed", tone: "warning" }, REMOVED: { label: "Removed earlier", tone: "neutral" } };
  const body = h("div", { class: "dialog__body" });
  const foot = h("div", { class: "dialog__foot" });
  const dialog = h("dialog", { class: "dialog dialog--calendar", "aria-label": "Upload content calendar" },
    h("div", { class: "dialog__head" }, h("h2", null, "Upload content calendar"), ui.iconButton({ label: "Close", iconName: "close", onClick: () => dialog.close() })), body, foot);
  const fail = (error) => { if (!error.friendly) console.error(error); choose(error.friendly ? error.message : "This file could not be read. Copy the month from Google Sheets and paste it instead."); };

  function choose(message = "") {
    const input = h("input", { type: "file", class: "field__control", id: "calendar-file", accept: ".xlsx,.csv", onChange: () => { if (input.files[0]) load(() => calendarFile.open(input.files[0])); } });
    const area = ui.field({ label: "Or paste the cells from Google Sheets", type: "textarea", rows: 4, hint: "Copy the month's tab, with its heading row, and paste it here." });
    body.replaceChildren(
      h("p", { class: "form__intro" }, `Every content date becomes a task in ${project.name}, with the design deadline 1 or 2 weeks before it is posted.`),
      message && h("p", { class: "calendar__problem", role: "alert" }, message),
      h("div", { class: "field" }, h("label", { class: "field__label", for: "calendar-file" }, "Content calendar file"), input, h("p", { class: "field__hint" }, "In Google Sheets, choose File, Download, Microsoft Excel (.xlsx).")), area);
    foot.replaceChildren(h("p", { class: "form__message" }), ui.button({ label: "Cancel", onClick: () => dialog.close() }),
      ui.button({ label: "Read pasted cells", variant: "primary", onClick: () => { const text = area.querySelector("textarea").value; if (text.trim()) load(async () => calendarFile.paste(text)); else choose("Choose a file, or paste the cells first."); } }));
  }

  async function load(get) {
    body.replaceChildren(h("p", { role: "status" }, "Reading the calendar..."));
    foot.replaceChildren();
    try { const sheets = await get(); await show(sheets, await firstCalendar(sheets)); } catch (error) { fail(error); }
  }

  /* The project's month, otherwise the first tab that holds a calendar */
  async function firstCalendar(sheets) {
    const best = calendarFile.pick(sheets.map((sheet) => sheet.name), near);
    for (const index of [best, ...sheets.keys()]) {
      try { calendarFile.readRows(await sheets[index].rows(), near); return index; } catch (error) { if (!error.friendly) throw error; }
    }
    return best;
  }
  const outside = (row) => row.date < project.startDate || row.date > project.dueDate;

  /* keepDays: use the written days, for a calendar that still has last year's dates */
  async function show(sheets, chosen, keepDays = null) {
    let read = { rows: [], undated: 0, lastYear: false }, message = "";
    try { read = calendarFile.readRows(await sheets[chosen].rows(), near); } catch (error) { if (!error.friendly || sheets.length === 1) throw error; message = error.message; }
    const wrong = read.rows.filter((row) => row.warning);
    if (keepDays === null) keepDays = read.lastYear;
    const { rows, gone } = calendarService.compare(project.id, read.rows.map((row) => { const date = keepDays ? row.dayDate : row.date; return { ...row, date, moved: date !== row.date && row.date, description: row.about }; }));
    const written = [...new Set(wrong.map((row) => row.day))].join(", ");
    const finished = (row) => row.item && (store.byId("tasks", row.item.taskId) || {}).status === "COMPLETED";
    const usable = (row) => row.state !== "SAME" && !finished(row);
    const boxes = rows.map((row) => h("input", { type: "checkbox", checked: usable(row) && row.state !== "REMOVED" && !row.posted && !(row.state === "NEW" && outside(row)), disabled: !usable(row), "aria-label": `${row.title}, ${utils.formatDate(row.date)}`, onChange: () => count() }));
    const people = store.where("users", { status: "ACTIVE" }).filter((user) => user.role !== "FINANCE");
    const person = ui.field({ label: "Assign new tasks to", value: (people.find((user) => user.role === "CREATIVE") || { id: "" }).id, options: [{ value: "", label: "Not assigned" }, ...people.map((user) => ({ value: user.id, label: user.name }))] });
    const time = ui.field({ label: "Design deadline", value: String(lead), options: Object.entries(leads).map(([value, label]) => ({ value, label })), onChange: (event) => { lead = Number(event.target.value); rows.forEach((row, index) => { deadlines[index].textContent = deadline(row); }); } });
    const deadline = (row) => `Design deadline ${utils.formatDate(calendarService.designDue(row.date, lead))}`;
    const deadlines = rows.map((row) => h("span", { class: "cell-detail" }, deadline(row)));
    const save = ui.button({ label: "Add tasks", variant: "primary", onClick: () => {
      const picked = rows.filter((row, index) => boxes[index].checked).map(({ date, title, description, links }) => ({ date, title, description, links }));
      const result = calendarService.importRows(project, picked, person.querySelector("select").value || null, lead);
      if (result.errors) { ui.toast(Object.values(result.errors)[0]); return; }
      dialog.close(); done("Content calendar added");
    } });
    const count = () => { const picked = boxes.filter((box) => box.checked).length; save.disabled = !picked; save.textContent = picked ? `Add ${utils.plural(picked, "content date")}` : "Nothing to add"; };
    body.replaceChildren(...[
      h("div", { class: "form__grid" }, sheets.length > 1 && ui.field({ label: "Tab in the file", value: String(chosen), options: sheets.map((sheet, index) => ({ value: String(index), label: sheet.name })), onChange: (event) => show(sheets, Number(event.target.value)).catch(fail) }), person, time),
      message && h("p", { class: "calendar__problem", role: "alert" }, message),
      wrong.length > 0 && h("div", { class: "calendar__problem", role: "alert" },
        h("p", null, h("strong", null, `${utils.plural(wrong.length, "date")} ${wrong.length === 1 ? "does" : "do"} not match the day in the calendar. `), read.lastYear ? "The calendar still has last year's dates." : "Check them before you add them."),
        h("label", { class: "check" }, h("input", { type: "checkbox", checked: keepDays, onChange: (event) => show(sheets, chosen, event.target.checked).catch(fail) }), `Keep the written days (${written}) and correct the dates`)),
      h("ul", { class: "rows calendar__rows" }, rows.map((row, index) => h("li", null, h("label", { class: "check calendar__row" }, boxes[index], h("span", null, h("strong", null, calendarService.taskName(row)), h("span", { class: "calendar__title" }, row.title), ["NEW", "MOVED"].includes(row.state) && !finished(row) && deadlines[index],
        row.moved ? h("span", { class: "cell-detail" }, `Corrected from ${utils.formatDate(row.moved)}`) : row.warning && !keepDays && h("span", { class: "calendar__warning" }, row.warning), row.links.length > 0 && h("span", { class: "cell-detail" }, `Links: ${row.links.map((link) => link.label).join(", ")}`), row.state === "MOVED" && h("span", { class: "cell-detail" }, `Was ${utils.formatDate(row.item.date)}`))),
        h("div", { class: "rows__side" }, ui.badge(finished(row) ? { label: "Completed", tone: "success" } : row.posted && row.state === "NEW" ? { label: "Already posted", tone: "neutral" }   : row.state === "NEW" && outside(row) ? { label: "Outside this project", tone: "neutral" } : STATES[row.state]))))),
      read.undated > 0 && h("p", { class: "muted" }, `${utils.plural(read.undated, "row")} without a date ${read.undated === 1 ? "is" : "are"} left out.`),
      gone.length > 0 && h("p", { class: "muted" }, `No longer in the calendar, but still in the tasks: ${gone.map((item) => `${item.title} (${utils.formatDate(item.date)})`).join("; ")}. Remove them yourself if they are cancelled.`)
    ].filter(Boolean));
    foot.replaceChildren(h("p", { class: "form__message" }), ui.button({ label: "Choose another file", onClick: () => choose() }), save);
    count();
  }

  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  choose();
  dialog.showModal();
};
