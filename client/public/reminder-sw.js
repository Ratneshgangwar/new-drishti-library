self.addEventListener("push", (event) => {
  const tag = event.data?.json()?.tag || "library-renewal";
  event.waitUntil(
    self.registration.showNotification("New Drishti Library", {
      body: "Your membership renewal is due soon. Open Fees to see the date.",
      icon: "/LibraryLogo.png",
      tag,
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/member-services"));
});
