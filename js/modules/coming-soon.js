Creadix.pages.comingSoon = function (item) {
  const { h, ui, router } = Creadix;
  return [
    ui.pageHead({ title: item.label, intro: item.purpose }),
    h("div", { class: "panel panel__body" }, ui.empty({
      title: "Coming soon",
      text: "This module comes after the five core modules are approved.",
      action: ui.linkButton({ label: "Go to Executive Overview", href: router.href("overview") })
    }))
  ];
};
