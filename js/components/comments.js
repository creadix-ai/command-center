/* A comment section with replies and @mentions, used on tasks and deliverables. */
Creadix.commentThread = function ({ comments, onSend, handles, about = null, title = "Comments" }) {
  const { h, ui, utils, store } = Creadix;
  const { small, done } = Creadix.helpers;

  /* Names after @ are shown in bold when they match someone */
  function commentText(comment) {
    const names = comment.mentions.map((id) => store.byId("users", id)).filter(Boolean).flatMap(handles).map((name) => "@" + name.toLowerCase());
    return h("p", { class: "comment__text" }, comment.text.split(/(@\p{L}+)/u).map((part) => names.includes(part.toLowerCase()) ? h("strong", { class: "mention" }, part) : part));
  }

  /* about: a choice of what a new comment is for, such as one deliverable */
  function box(parent, onCancel) {
    const field = ui.field({ label: parent ? "Reply" : "Add a comment", type: "textarea", hint: "Type @ and a first name to notify someone." });
    const area = field.querySelector("textarea");
    const topic = !parent && about ? ui.field({ label: about.label, options: about.options, value: about.value }) : null;
    const mention = ui.field({ label: "Mention", options: [{ value: "", label: "Choose a person" }, ...store.where("users", { status: "ACTIVE" }).filter((user) => user.id !== store.currentUser().id && user.role !== "FINANCE").map((user) => ({ value: handles(user)[0], label: user.name }))],
      onChange: (event) => { if (!event.target.value) return; area.value = `${area.value}${area.value && !/\s$/.test(area.value) ? " " : ""}@${event.target.value} `; event.target.value = ""; area.focus(); } });
    const send = () => {
      const result = onSend(area.value, parent ? parent.id : null, topic ? topic.querySelector("select").value : null);
      if (result.errors) { ui.toast(Object.values(result.errors)[0]); return area.focus(); }
      done(parent ? "Reply sent" : "Comment added");
    };
    return h("div", { class: "comment-box" }, topic, field, h("div", { class: "comment-box__foot" }, mention, h("div", { class: "row" }, onCancel && ui.button({ label: "Cancel", onClick: onCancel }), ui.button({ label: parent ? "Send reply" : "Send comment", variant: "primary", onClick: send }))));
  }

  const head = (comment) => h("p", { class: "comment__head" }, h("strong", null, comment.user), h("span", { class: "cell-detail" }, utils.formatDateTime(new Date(comment.at))));
  const total = comments.reduce((sum, comment) => sum + 1 + comment.replies.length, 0);
  return ui.panel({ title: total ? `${title}, ${total}` : title, body: h("div", null,
    h("ul", { class: "comments" }, comments.map((comment) => {
      const slot = h("div");
      const reply = onSend && small("Reply", () => { slot.replaceChildren(box(comment, () => slot.replaceChildren())); slot.querySelector("textarea").focus(); }, "Reply to " + comment.user);
      return h("li", { class: "comment" }, head(comment), comment.topic && h("p", { class: "comment__topic" }, comment.topic), commentText(comment),
        comment.replies.length > 0 && h("ul", { class: "comment__replies" }, comment.replies.map((entry) => h("li", null, head(entry), commentText(entry)))), reply, slot);
    })), onSend ? box(null) : !total && h("p", { class: "muted" }, "No comments.")) });
};
