/* Reads a content calendar in the browser: an Excel file, a CSV file, or cells
   copied from Google Sheets. The file itself is never sent anywhere. */
Creadix.calendarFile = (function () {
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };
  const DAYS = [["minggu", "ahad", "sunday", "sun"], ["senin", "monday", "mon"], ["selasa", "tuesday", "tue"], ["rabu", "wednesday", "wed"], ["kamis", "thursday", "thu"], ["jumat", "jum'at", "friday", "fri"], ["sabtu", "saturday", "sat"]];
  const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const problem = (message) => { const error = new Error(message); error.friendly = true; return error; };
  const iso = (year, month, day) => { const date = new Date(Date.UTC(year, month - 1, day)); return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null; };

  /* ---- Text: cells separated by tabs or commas, with quotes ---- */
  function table(text, separator) {
    const rows = [[]];
    let cell = "", quoted = false;
    const source = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
    const endCell = () => { rows[rows.length - 1].push(cell.trim()); cell = ""; };
    for (let at = 0; at < source.length; at += 1) {
      const letter = source[at];
      if (quoted) { if (letter !== '"') cell += letter; else if (source[at + 1] === '"') { cell += '"'; at += 1; } else quoted = false; }
      else if (letter === '"' && !cell) quoted = true;
      else if (letter === separator) endCell();
      else if (letter === "\n") { endCell(); rows.push([]); }
      else cell += letter;
    }
    endCell();
    return rows;
  }

  /* ---- Excel: a zip file with XML inside ---- */
  async function unzip(buffer) {
    const view = new DataView(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
    if (end < 0) throw problem("This is not an Excel file. In Google Sheets, choose File, Download, Microsoft Excel (.xlsx).");
    const entries = new Map();
    let at = view.getUint32(end + 16, true);
    for (let index = view.getUint16(end + 10, true); index > 0; index -= 1) {
      const nameLength = view.getUint16(at + 28, true);
      const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
      entries.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), full: view.getUint32(at + 24, true), start: view.getUint32(at + 42, true) });
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return async (name) => {
      const entry = entries.get(name);
      if (!entry) return null;
      if (entry.full > 60e6) throw problem("This file is too large. Copy the month from Google Sheets and paste it instead.");
      const from = entry.start + 30 + view.getUint16(entry.start + 26, true) + view.getUint16(entry.start + 28, true);
      const data = new Blob([new Uint8Array(buffer, from, entry.size)]);
      const text = entry.method === 0 ? await data.text() : await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      return new DOMParser().parseFromString(text, "application/xml");
    };
  }
  const all = (node, name) => [...node.getElementsByTagNameNS("*", name)];
  const textOf = (node) => all(node, "t").filter((item) => item.parentNode.localName !== "rPh").map((item) => item.textContent).join("");

  async function readExcel(buffer) {
    const open = await unzip(buffer);
    const [book, relations, strings] = [await open("xl/workbook.xml"), await open("xl/_rels/workbook.xml.rels"), await open("xl/sharedStrings.xml")];
    if (!book || !relations) throw problem("This Excel file could not be read. Download it from Google Sheets again.");
    const shared = strings ? all(strings, "si").map(textOf) : [];
    const targets = new Map(all(relations, "Relationship").map((item) => [item.getAttribute("Id"), item.getAttribute("Target")]));
    const relationId = (sheet) => sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || sheet.getAttribute("r:id");
    /* Links behind cells, such as REF and LINK, by cell name: "G8" */
    async function linksOf(page, target) {
      const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
      const file = await open(path.replace(/([^/]+)$/, "_rels/$1.rels"));
      const urls = new Map(file ? all(file, "Relationship").map((item) => [item.getAttribute("Id"), item.getAttribute("Target")]) : []);
      return new Map(all(page, "hyperlink").map((item) => [item.getAttribute("ref"), urls.get(relationId(item))]));
    }
    return all(book, "sheet").map((sheet) => ({ name: sheet.getAttribute("name"), rows: async () => {
      const target = targets.get(relationId(sheet));
      const page = await open(target.startsWith("/") ? target.slice(1) : "xl/" + target);
      const rows = [];
      all(page, "row").forEach((row) => {
        const cells = [];
        all(row, "c").forEach((cell) => {
          const column = [...cell.getAttribute("r").replace(/\d/g, "")].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
          const type = cell.getAttribute("t"), value = all(cell, "v")[0];
          cells[column] = type === "s" ? shared[Number(value && value.textContent)] || "" : type === "inlineStr" ? textOf(cell) : value ? type === "str" || type === "b" || type === "e" ? value.textContent : Number(value.textContent) : "";
        });
        rows[Number(row.getAttribute("r")) - 1] = Array.from(cells, (value) => typeof value === "string" ? value.trim() : value === undefined ? "" : value);
      });
      const result = Array.from(rows, (row) => row || []);
      result.links = await linksOf(page, target);
      return result;
    } }));
  }

  /* ---- Meaning ---- */
  /* The year is often missing or old in the calendar, so the one nearest to the project counts */
  function dateOf(value, near) {
    let day, month;
    if (typeof value === "number") {
      if (value < 30000 || value > 70000) return null;
      const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
      day = date.getUTCDate(); month = date.getUTCMonth() + 1;
    } else {
      const text = String(value || "").trim().toLowerCase().replace(/^[a-z']+,\s*/, "");
      const words = text.match(/^(\d{1,2})[\s./-]*([a-z]{3})[a-z]*\b/);
      const international = text.match(/^\d{4}-(\d{1,2})-(\d{1,2})/), numbers = text.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-]\d{2,4})?$/);
      if (words) { day = Number(words[1]); month = MONTHS[words[2]]; } else if (international) { month = Number(international[1]); day = Number(international[2]); } else if (numbers) { day = Number(numbers[1]); month = Number(numbers[2]); }
    }
    if (!day || !month) return null;
    const base = Number(near.slice(0, 4));
    const distance = (date) => Math.abs(Date.parse(date) - Date.parse(near));
    return [base - 1, base, base + 1].map((year) => iso(year, month, day)).filter(Boolean).sort((a, b) => distance(a) - distance(b))[0] || null;
  }
  const dayProblem = (written, date) => {
    const named = DAYS.findIndex((names) => names.includes(String(written || "").trim().toLowerCase()));
    const actual = new Date(date + "T00:00:00Z").getUTCDay();
    return named >= 0 && named !== actual ? `The calendar says ${String(written).trim()}, but this is a ${NAMES[actual]}.` : null;
  };

  /* The nearest date that falls on the day written in the calendar */
  function onWrittenDay(written, date) {
    const named = DAYS.findIndex((names) => names.includes(String(written || "").trim().toLowerCase()));
    if (named < 0) return date;
    const shift = (named - new Date(date + "T00:00:00Z").getUTCDay() + 10) % 7 - 3;
    return Creadix.utils.addDays(date, shift);
  }

  const HEADERS = { day: /^(day|hari)$/, date: /^(date|tanggal|tgl)\b/, format: /^(content output|output|format|content type|jenis)/, pillar: /pillar|pilar/, title: /^(content title|title|judul|topic|topik)/, brief: /^brief/, status: /^status/, deadline: /^deadline/, ref: /^(ref|reference|referensi)$/, link: /^link$/ };

  /* One entry per dated row. near: a date inside the project */
  function readRows(cells, near) {
    const clean = (value) => String(value === undefined || value === null ? "" : value).trim();
    const find = (row, pattern) => (row || []).findIndex((value) => pattern.test(clean(value).toLowerCase()));
    const top = cells.findIndex((row) => find(row, HEADERS.date) >= 0 && (find(row, HEADERS.title) >= 0 || find(row, HEADERS.format) >= 0));
    if (top < 0) throw problem("No content calendar was found here. It needs a heading row with Date Post and Content Title.");
    const columns = Object.fromEntries(Object.entries(HEADERS).map(([key, pattern]) => [key, find(cells[top], pattern)]));
    // These stand one row lower, under Design/Video
    ["status", "deadline", "ref", "link"].forEach((key) => { if (columns[key] < 0) columns[key] = find(cells[top + 1], HEADERS[key]); });
    const letter = (index) => index < 26 ? String.fromCharCode(65 + index) : letter(Math.floor(index / 26) - 1) + letter(index % 26);
    const linkIn = (row, line, key) => {
      if (columns[key] < 0) return null;
      const url = (cells.links && cells.links.get(letter(columns[key]) + line)) || (clean(row[columns[key]]).match(/https:\/\/\S+/) || [])[0];
      return /^https:\/\/\S{3,1990}$/.test(url || "") ? url : null;
    };
    const get = (row, key) => columns[key] < 0 ? "" : clean(row[columns[key]]);
    const rows = [];
    let undated = 0;
    cells.slice(top + 1).forEach((row, index) => {
      const title = get(row, "title"), format = get(row, "format"), pillar = get(row, "pillar");
      const date = columns.date < 0 ? null : dateOf(row[columns.date], near);
      if (!date) { if (format && title && !HEADERS.title.test(title.toLowerCase())) undated += 1; return; }
      const name = (title ? [format, title].filter(Boolean).join(": ") : [format, pillar].filter(Boolean).join(", ") || "Content").replace(/\s+/g, " ");
      const brief = get(row, "brief"), ref = get(row, "ref"), deadline = columns.deadline < 0 ? "" : row[columns.deadline];
      const designBy = typeof deadline === "number" ? dateOf(deadline, near) : null;
      const links = [["ref", "Reference"], ["link", "Work folder"], ["brief", "Brief"]].map(([key, label]) => ({ label, url: linkIn(row, top + 2 + index, key) })).filter((item, at, list) => item.url && list.findIndex((other) => other.url === item.url) === at);
      rows.push({ date, day: get(row, "day"), dayDate: onWrittenDay(get(row, "day"), date), links, title: name.length > 180 ? name.slice(0, 177) + "..." : name, about: [(designBy || clean(deadline)) && `Design deadline: ${designBy ? Creadix.utils.formatDate(designBy) : clean(deadline)}`, pillar && `Content pillar: ${pillar}`, brief && "\n" + (brief.length > 4000 ? brief.slice(0, 4000) + "..." : brief), ref && !/^https:\/\/\S+$/.test(ref) && `\nReference: ${ref.slice(0, 500)}`].filter(Boolean).join("\n"),
        warning: dayProblem(get(row, "day"), date), posted: /^(posted|published|done|sudah)/i.test(get(row, "status")) });
    });
    if (!rows.length) throw problem("The headings were found, but no row has a date.");
    // A calendar copied from last year: every written day is off by the same number of days
    const shifts = rows.map((row) => (Date.parse(row.dayDate) - Date.parse(row.date)) / 86400000);
    return { rows, undated, lastYear: rows.length > 2 && shifts[0] !== 0 && shifts.every((shift) => shift === shifts[0]) };
  }

  /* The tab of the project's month, such as "Januari 2027" or "2027 January" */
  function pick(names, near) {
    const month = Number(near.slice(5, 7)), year = near.slice(0, 4);
    const score = (name) => { const text = name.toLowerCase(); const found = (text.match(/[a-z]{3,}/g) || []).some((word) => MONTHS[word.slice(0, 3)] === month); return found ? 1 + (text.includes(year) ? 2 : /\d{4}/.test(text) ? -1 : 0) : 0; };
    const best = names.map((name, index) => ({ index, score: score(name) })).sort((a, b) => b.score - a.score || b.index - a.index)[0];
    return best && best.score > 0 ? best.index : 0;
  }

  async function open(file) {
    if (file.size > 60e6) throw problem("This file is too large. Copy the month from Google Sheets and paste it instead.");
    if (/\.csv$/i.test(file.name)) { const text = await file.text(); return [{ name: file.name, rows: async () => table(text, (text.split("\n")[0].match(/;/g) || []).length > (text.split("\n")[0].match(/,/g) || []).length ? ";" : ",") }]; }
    if (typeof DecompressionStream === "undefined") throw problem("This browser is too old to read Excel files. Copy the month from Google Sheets and paste it instead.");
    return readExcel(await file.arrayBuffer());
  }
  const paste = (text) => [{ name: "Pasted cells", rows: async () => table(text, "\t") }];

  return { open, paste, readRows, pick };
})();
