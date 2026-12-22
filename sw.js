/* Madina Signage service worker (2026-12-22)
   - Page/navigation: network-first, so updates and the 30-minute
     auto-refresh always get the freshest signage; cached copy only
     when offline.
   - Images/icons: stale-while-revalidate (fast start, refreshed behind).
   - Audio/video + weather API: pass through untouched (range requests
     and live weather must never be served stale). */
"use strict";
var VERSION = "madina-signage-v1";
var SHELL = [
  "./",
  "index.html",
  "manifest.json",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-192.png",
  "icon-maskable-512.png",
  "apple-touch-icon.png",
  "logo.jpg",
  "qr-menu.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(VERSION)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === VERSION ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // weather API etc: live
  if (/\.(mp3|mp4|m4a|ogg|webm)$/i.test(url.pathname)) return; // media: live, range-safe

  if (req.mode === "navigate" || /\.html?$/i.test(url.pathname) || url.pathname.endsWith("/")) {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put("index.html", copy); });
        return res;
      }).catch(function () {
        return caches.match("index.html").then(function (hit) {
          return hit || caches.match("./");
        });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      var refresh = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || refresh;
    })
  );
});
