/* The sign-in screen. Google draws the button and hands over a signed proof of
   identity, which the server checks. */
Creadix.signIn = (function () {
  const { h, connection } = Creadix;
  let node = null;

  const parts = () => document.querySelectorAll("#sidebar, #workspace");
  function close() {
    if (node) node.remove();
    node = null;
    parts().forEach((part) => { part.inert = false; });
  }

  function open(message = "") {
    close();
    const { brand, logos, product } = Creadix.data.workspace;
    const note = h("p", { class: "entry__message", role: "alert" }, message);
    const button = h("div", { class: "entry__google" });
    node = h("section", { class: "entry", "aria-label": "Sign in" }, h("div", { class: "entry__box entry__box--narrow" },
      h("img", { class: "entry__logo", src: logos.light.full, alt: `${brand} ${product}` }),
      h("h1", { tabindex: "-1" }, "Sign in to Command Center"),
      h("p", { class: "entry__text" }, "Use the Google account your Founder invited."), button, note,
      h("p", { class: "entry__text" }, h("a", { href: "privacy.html" }, "Privacy"))));
    parts().forEach((part) => { part.inert = true; });
    document.body.append(node);
    node.querySelector("h1").focus();

    async function use({ credential }) {
      note.textContent = "Signing in…";
      try { await connection.login(credential); close(); } catch (error) { note.textContent = error.code ? error.message : "The server could not be reached. Check your connection and try again."; }
    }
    draw(button, note, use);
  }

  /* Google's script loads separately and may arrive later */
  function draw(button, note, use, tries = 0) {
    const google = window.google && window.google.accounts && window.google.accounts.id;
    if (google) {
      google.initialize({ client_id: Creadix.config.clientId, callback: use, auto_select: false });
      google.renderButton(button, { type: "standard", theme: "outline", size: "large", text: "signin_with", locale: "en" });
    } else if (tries < 40) setTimeout(() => draw(button, note, use, tries + 1), 250);
    else note.textContent = "The Google button could not load. Check your connection or ad blocker, then reload the page.";
  }

  return { open, close };
})();
