/* Sends one person an in-app notification. Nobody is told about their own actions. */
Creadix.notify = function ({ userId, category, text, path }) {
  const { store } = Creadix;
  if (!userId || userId === store.currentUser().id) return;
  store.create("notifications", { userId, category, text, path, createdAt: new Date().toISOString() });
};
