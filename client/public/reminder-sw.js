self.addEventListener("push", (event) => {
  const tag = event.data?.json()?.tag || "library-renewal";
  event.waitUntil(
    self.registration.showNotification("New Drishti Library", {
      body: event.data?.json()?.text || "Your library fees are due. Open Fees for details.",
      icon: "/LibraryLogo.png",
      tag,
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/member-services"));
});
