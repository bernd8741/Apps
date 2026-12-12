// Scope: Loipenradar only. Live reports, weather and maps are never cached here.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.mode!=='navigate'||!url.href.startsWith(self.registration.scope))return;
  event.respondWith(fetch(event.request).catch(()=>new Response(
    '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Loipenradar offline</title><body style="font:16px system-ui;padding:24px;color:#153b50"><h1>Loipenradar</h1><p>Keine Internetverbindung. Aktuelle Loipen- und Wetterdaten können gerade nicht geladen werden.</p><button onclick="location.reload()">Erneut versuchen</button></body></html>',
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});
