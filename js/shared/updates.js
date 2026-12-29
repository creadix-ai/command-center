/* Tells people when a newer version of the website is online, so nobody keeps
   working on old pages in a tab that has been open for a long time. */
(function () {
  const { h, ui } = Creadix;
  const stampOf = (html) => (html.match(/js\/app\.js\?v=([a-f0-9]+)/) || [])[1];
  const current = stampOf(document.documentElement.innerHTML);
  let shown = false;
  let last = 0;

  async function look() {
    if (shown || !current || document.hidden || Date.now() - last < 240000) return;
    last = Date.now();
    try {
      const response = await fetch("index.html?check=" + last, { cache: "no-store", credentials: "omit" });
      const latest = response.ok && stampOf(await response.text());
      if (!latest || latest === current) return;
      shown = true;
      document.body.append(h("div", { class: "update-bar", role: "status" }, "A new version of Command Center is ready.",
        ui.button({ label: "Reload", variant: "primary", onClick: () => location.reload() })));
    } catch (error) { /* offline: look again later */ }
  }
  setInterval(look, 300000);
  document.addEventListener("visibilitychange", look);
})();
