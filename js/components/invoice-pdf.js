/* The invoice page. layout() places every line once; preview() draws the same
   places on screen and pdf() writes them to a file, so both always match. */
Creadix.invoicePage = (function () {
  const { utils } = Creadix;
  const PAGE = { width: 595, height: 842, left: 40, right: 555, bottom: 806 };
  const BLUE = "#0a3760", RED = "#8f1417", INK = "#1a1a1a", GREY = "#666666", WHITE = "#ffffff";
  const rupiah = utils.formatRupiah;

  /* Letter widths of Helvetica, from space to ~, in thousandths of the size */
  const REGULAR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  /* The PDF font holds Western letters only */
  const plain = (text) => String(text === null || text === undefined ? "" : text).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2022/g, "-").replace(/\u2026/g, "...")
    .replace(/[\t\u00a0\u202f]/g, " ").replace(/[^\x20-\x7e\u00a1-\u00ff]/g, "?");
  const widthOf = (text, size, bold) => [...text].reduce((sum, letter) => sum + ((bold ? BOLD : REGULAR)[letter.charCodeAt(0) - 32] || 556), 0) * size / 1000;

  function wrap(text, width, size, bold) {
    const lines = [];
    String(text || "").split(/\r?\n/).forEach((paragraph) => {
      let line = "";
      plain(paragraph).split(" ").forEach((word) => {
        while (widthOf(word, size, bold) > width) { // a word longer than the column
          let cut = word.length;
          while (widthOf(word.slice(0, cut), size, bold) > width) cut -= 1;
          if (line) { lines.push(line); line = ""; }
          lines.push(word.slice(0, cut)); word = word.slice(cut);
        }
        const longer = line ? line + " " + word : word;
        if (widthOf(longer, size, bold) > width) { lines.push(line); line = word; } else line = longer;
      });
      if (line) lines.push(line);
    });
    return lines;
  }

  const periodText = (start, end) => `${utils.formatDate(start)} to ${utils.formatDate(end)}`;

  /* Closer lines are used only when they save a page */
  function layout(invoice) {
    const versions = [12.5, 11.5, 10.8].map((step) => place(invoice, step));
    const fewest = Math.min(...versions.map((pages) => pages.length));
    return versions.find((pages) => pages.length === fewest);
  }

  /* Returns pages of { rect | text | logo } with y measured from the top */
  function place(invoice, STEP) {
    const { seller } = invoice;
    const pages = [];
    let page, y;
    const rect = (x, top, width, height, fill) => page.push({ kind: "rect", x, y: top, width, height, fill });
    const text = (value, x, base, { size = 9, bold = false, fill = INK, align = "left" } = {}) => {
      const clean = plain(value);
      const width = widthOf(clean, size, bold);
      page.push({ kind: "text", text: clean, x: align === "right" ? x - width : align === "center" ? x - width / 2 : x, y: base, size, bold, fill });
    };
    const paragraph = (value, x, base, width, style = {}, step = 13) => { const lines = wrap(value, width, style.size || 9, style.bold); lines.forEach((line, index) => text(line, x, base + index * step, style)); return base + lines.length * step; };
    const COLUMNS = { number: 56, text: 78, quantity: 358, price: 455, amount: 547 };

    function tableHead() {
      rect(PAGE.left, y, PAGE.right - PAGE.left, 22, BLUE);
      const style = { bold: true, fill: WHITE };
      text("NO", COLUMNS.number, y + 14, { ...style, align: "center" });
      text("DESCRIPTION", COLUMNS.text, y + 14, style);
      text("QTY", COLUMNS.quantity, y + 14, { ...style, align: "center" });
      text("UNIT PRICE", COLUMNS.price, y + 14, { ...style, align: "right" });
      text("AMOUNT", COLUMNS.amount, y + 14, { ...style, align: "right" });
      y += 38;
    }
    function newPage(withTable) {
      page = []; pages.push(page); y = 40;
      if (pages.length > 1) { text(`${invoice.number || "Preview"}, continued`, PAGE.left, y + 6, { size: 9, fill: GREY }); y += 20; if (withTable) tableHead(); }
    }
    const room = (height, withTable) => { if (y + height > PAGE.bottom) newPage(withTable); };

    newPage(false);
    rect(0, 0, PAGE.width, 92, BLUE);
    rect(PAGE.left, 14, 92, 64, WHITE);
    page.push({ kind: "logo", x: PAGE.left + 14, y: 18.7, width: 64, height: 54.6 });
    text("INVOICE", PAGE.right, 58, { size: 34, bold: true, fill: WHITE, align: "right" });

    let left = paragraph((seller.companyName || "").toUpperCase(), PAGE.left, 118, 280, { size: 11, bold: true }, 14) + 1;
    left = paragraph(seller.address, PAGE.left, left, 260);
    if (seller.phone) left = paragraph(seller.phone, PAGE.left, left, 260);
    if (seller.email) left = paragraph(seller.email, PAGE.left, left, 260);
    const fact = (label, value, base, strong) => { text(label, 350, base, { size: 9, bold: true, fill: BLUE }); text(value, PAGE.right, base, { size: strong ? 11 : 9, bold: strong, align: "right" }); };
    fact("INVOICE NO", invoice.number || "Not issued yet", 118, true);
    fact("DATE", utils.formatDate(invoice.date), 135);
    fact("DUE DATE", utils.formatDate(invoice.dueDate), 152);

    const top = Math.max(left, 161) + 12;
    text("BILL TO", PAGE.left, top + 14, { bold: true, fill: BLUE });
    left = paragraph(invoice.company.toUpperCase(), PAGE.left, top + 30, 280, { size: 11, bold: true }, 14) + 1;
    if (invoice.address) left = paragraph(invoice.address, PAGE.left, left, 260);
    rect(350, top, PAGE.right - 350, 20, BLUE);
    text("PROJECT DURATION", (350 + PAGE.right) / 2, top + 13.5, { bold: true, fill: WHITE, align: "center" });
    fact("START DATE", utils.formatDate(invoice.periodStart), top + 36);
    fact("END DATE", utils.formatDate(invoice.periodEnd), top + 52);
    y = Math.max(left, top + 58) + 14;
    tableHead();

    invoice.lines.forEach((line, index) => {
      const before = pages.length;
      room(60, true);
      if (index && pages.length === before) { rect(PAGE.left, y - 14, PAGE.right - PAGE.left, 0.8, INK); y += 4; }
      const start = y;
      text(line.client, COLUMNS.text, start, { size: 10.5, bold: true, fill: RED });
      text("1", COLUMNS.quantity, start, { align: "center" });
      text(rupiah(line.amount), COLUMNS.price, start, { align: "right" });
      text(rupiah(line.amount), COLUMNS.amount, start, { align: "right", bold: true });
      y += 13;
      text(periodText(line.start, line.end), COLUMNS.text, y, { size: 8.5, fill: GREY });
      y += STEP + 2;
      let number = 0;
      (line.services || "").split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean).forEach((entry) => {
        const heading = entry.endsWith(":"); // "Deliverables:" is a heading, other lines are numbered
        const lines = wrap(heading ? entry.slice(0, -1) : entry, 250, 9, heading);
        room(lines.length * STEP + (heading ? 16 : 0), true);
        if (heading) { number = 0; y += STEP - 9.5; } else { number += 1; text(String(number), COLUMNS.number, y, { align: "center", fill: GREY }); }
        lines.forEach((part) => { text(part, COLUMNS.text, y, { bold: heading }); y += STEP; });
      });
      y += STEP;
    });

    /* Total and payment stay together */
    const payment = [[seller.bankName, true], [seller.accountNumber && `Account number: ${seller.accountNumber}`, true], [seller.accountName && `a/n ${seller.accountName}`, false]].filter(([value]) => value);
    const rules = `Payment is due within ${seller.dueDays || 7} days, by ${utils.formatDate(invoice.dueDate)}.` + (seller.terms ? "\n" + seller.terms : "");
    const ruleLines = wrap(rules, PAGE.right - PAGE.left, 9);
    room(28 + 14 + 22 + 16 + payment.length * 14 + ruleLines.length * 13, false);
    y -= 8;
    rect(PAGE.left, y, 370, 28, BLUE);
    rect(PAGE.left + 370, y, PAGE.right - PAGE.left - 370, 28, RED);
    text("GRAND TOTAL", PAGE.left + 356, y + 18, { size: 11, bold: true, fill: WHITE, align: "right" });
    text(rupiah(invoice.total), COLUMNS.amount, y + 18.500, { size: 12, bold: true, fill: WHITE, align: "right" });
    y += 44;
    rect(PAGE.left, y, PAGE.right - PAGE.left, 20, BLUE);
    text("PAYMENT TO", PAGE.left + 10, y + 13.5, { bold: true, fill: WHITE });
    y += 36;
    payment.forEach(([value, bold]) => { text(value, PAGE.left, y, { size: 10, bold }); y += 14; });
    y += 4;
    ruleLines.forEach((line) => { text(line, PAGE.left, y); y += 13; });
    if (pages.length > 1) pages.forEach((entry, index) => { page = entry; text(`Page ${index + 1} of ${pages.length}`, PAGE.right, 822, { size: 8, fill: GREY, align: "right" }); });
    return pages;
  }

  const NS = "http://www.w3.org/2000/svg";
  function preview(invoice) {
    const make = (tag, attrs) => { const node = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); return node; };
    return layout(invoice).map((items, index, pages) => {
      const svg = make("svg", { viewBox: `0 0 ${PAGE.width} ${PAGE.height}`, class: "invoice-paper", role: "img", "aria-label": `Invoice ${invoice.number || "preview"}, page ${index + 1} of ${pages.length}` });
      items.forEach((item) => {
        if (item.kind === "rect") svg.append(make("rect", { x: item.x, y: item.y, width: item.width, height: item.height, fill: item.fill }));
        else if (item.kind === "logo") svg.append(make("image", { x: item.x, y: item.y, width: item.width, height: item.height, href: "assets/logo/creadix-logo-colour.png" }));
        else { const node = make("text", { x: item.x, y: item.y, "font-size": item.size, "font-weight": item.bold ? 700 : 400, fill: item.fill, textLength: widthOf(item.text, item.size, item.bold).toFixed(2), lengthAdjust: "spacingAndGlyphs" }); node.textContent = item.text; svg.append(node); }
      });
      if (invoice.status === "CANCELLED") { const mark = make("text", { x: 297, y: 470, "font-size": 84, "font-weight": 700, fill: RED, opacity: 0.22, "text-anchor": "middle", transform: "rotate(-32 297 450)" }); mark.textContent = "CANCELLED"; svg.append(mark); }
      return svg;
    });
  }

  /* The logo on white, as a JPEG, which a PDF can hold directly */
  function logo() {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
          const pen = canvas.getContext("2d");
          pen.fillStyle = "#ffffff"; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(image, 0, 0);
          resolve({ width: canvas.width, height: canvas.height, data: atob(canvas.toDataURL("image/jpeg", 0.95).split(",")[1]) });
        } catch (error) { resolve(null); }
      };
      image.onerror = () => resolve(null);
      image.src = "assets/logo/creadix-logo-colour.png";
    });
  }

  function write(pages, picture, title, cancelled) {
    const number = (value) => String(Math.round(value * 100) / 100);
    const color = (hex) => [1, 3, 5].map((at) => number(parseInt(hex.slice(at, at + 2), 16) / 255)).join(" ") + " rg";
    const safe = (text) => text.replace(/[\\()]/g, "\\$&");
    const objects = []; // object 1 is objects[0]
    const add = (body) => objects.push(body);
    const stream = (extra, data) => `<< ${extra}/Length ${data.length} >>\nstream\n${data}\nendstream`;
    add("<< /Type /Catalog /Pages 2 0 R >>");
    add(null);
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    add(picture ? stream(`/Type /XObject /Subtype /Image /Width ${picture.width} /Height ${picture.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode `, picture.data) : "<< >>");
    add(`<< /Title (${safe(plain(title))}) /Producer (Creadix Command Center) >>`);
    add("<< /Type /ExtGState /ca 0.22 >>");
    const kids = pages.map((items) => {
      const marks = items.map((item) => {
        if (item.kind === "rect") return `${color(item.fill)} ${number(item.x)} ${number(PAGE.height - item.y - item.height)} ${number(item.width)} ${number(item.height)} re f`;
        if (item.kind === "logo") return picture ? `q ${number(item.width)} 0 0 ${number(item.height)} ${number(item.x)} ${number(PAGE.height - item.y - item.height)} cm /Logo Do Q` : "";
        return `BT ${color(item.fill)} /${item.bold ? "Bold" : "Plain"} ${number(item.size)} Tf ${number(item.x)} ${number(PAGE.height - item.y)} Td (${safe(item.text)}) Tj ET`;
      });
      if (cancelled) marks.push(`q /Faint gs BT ${color(RED)} /Bold 84 Tf 0.85 0.53 -0.53 0.85 110 235 Tm (CANCELLED) Tj ET Q`);
      const content = add(stream("", marks.join("\n")));
      return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /Plain 3 0 R /Bold 4 0 R >> /ExtGState << /Faint 7 0 R >>${picture ? " /XObject << /Logo 5 0 R >>" : ""} >> /Contents ${content} 0 R >>`);
    });
    objects[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((kid) => kid + " 0 R").join(" ")}] >>`;
    let file = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    const places = objects.map((body, index) => { const at = file.length; file += `${index + 1} 0 obj\n${body}\nendobj\n`; return at; });
    const table = file.length;
    file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + places.map((at) => String(at).padStart(10, "0") + " 00000 n \n").join("")
      + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${table}\n%%EOF\n`;
    return Uint8Array.from(file, (letter) => letter.charCodeAt(0));
  }

  const fileName = (invoice) => `${invoice.number.replace(/\//g, "-")} ${plain(invoice.company).replace(/[^A-Za-z0-9 .-]/g, "").trim()}.pdf`;
  async function download(invoice) {
    const bytes = write(layout(invoice), await logo(), `Invoice ${invoice.number}`, invoice.status === "CANCELLED");
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const link = Creadix.h("a", { href: url, download: fileName(invoice) });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  return { layout, preview, download, fileName };
})();
