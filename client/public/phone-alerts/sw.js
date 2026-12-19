self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("push", event => {
  const payload=event.data?.json() || {};
  const admin=self.registration.scope.endsWith("/admin-alerts/");
  const fallback=admin?"/admin/dashboard":"/dashboard/updates";
  const oldIssue=admin && typeof payload.tag==="string" && payload.tag.startsWith("issue-");
  const renewal=payload.tag?.startsWith("membership-");
  const target=new URL(payload.url || (renewal?"/member-services":null) || (oldIssue?"/admin/dashboard?panel=issues":fallback),self.location.origin);
  const url=target.origin===self.location.origin?target.pathname+target.search+target.hash:fallback;
  event.waitUntil(self.registration.showNotification("New Drishti Library",{
    body:payload.text || (renewal?"Your membership renewal is due soon.":null) || (oldIssue?"A new seat issue needs attention.":"Test alert received."),
    icon:"/LibraryLogo.png",tag:payload.tag,data:{url}
  }).then(async () => {
    if (url === "/admin/dashboard?panel=fees" || url === "/member-services") {
      for (const client of await self.clients.matchAll({type:"window",includeUncontrolled:true}))
        client.postMessage({type:"library-fees-changed"});
    }
    if(payload.tag!=="portal-test") return;
    for(const client of await self.clients.matchAll({type:"window",includeUncontrolled:true}))
      client.postMessage({type:"portal-test-shown",role:admin?"admin":"student"});
  }));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
