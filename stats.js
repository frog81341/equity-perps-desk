/* Cookie-free visit counter. Sends only a counter increment (no identifiers, no page content)
   to the public Abacus API (https://abacus.jasoncameron.dev). Skipped on localhost, and when
   the browser sends Do Not Track or Global Privacy Control. Referrers are stored as a coarse
   bucket (github, search, reddit, …), never as a full URL. */
(function () {
  try {
    var host = location.hostname || "";
    if (host === "localhost" || host === "127.0.0.1") return;
    if (navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return;
    var NS = "epd-c4f8a2";
    var BASE = "https://abacus.jasoncameron.dev/hit/" + NS + "/";
    var day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    function hit(k) {
      fetch(BASE + encodeURIComponent(k), { mode: "no-cors", keepalive: true, cache: "no-store" }).catch(function () {});
    }
    function slug() {
      var p = (location.pathname || "/").replace(/\/+$/, "");
      if (!p || p.charAt(p.length - 1) === "/") p += "index";
      p = p.replace(/^.*\/equity-perps-desk/, "").replace(/^\//, "").replace(/\.html$/, "") || "index";
      p = p.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 40);
      return p || "index";
    }
    function refBucket() {
      var q = "";
      try { var s = new URLSearchParams(location.search); q = (s.get("ref") || s.get("utm_source") || "").toLowerCase(); } catch (e) {}
      var h = "";
      try { if (document.referrer) h = new URL(document.referrer).hostname.toLowerCase(); } catch (e) {}
      var src = q || h;
      if (!src) return "direct";
      if (/github/.test(src)) return "github";
      if (/google|bing|duckduckgo|yahoo|baidu|brave/.test(src)) return "search";
      if (/reddit/.test(src)) return "reddit";
      if (/twitter|x\.com|t\.co|^x$/.test(src)) return "x";
      if (/discord/.test(src)) return "discord";
      if (/dev\.to|devto/.test(src)) return "devto";
      if (/news\.ycombinator|hn\b/.test(src)) return "hn";
      if (/telegram|t\.me/.test(src)) return "telegram";
      if (/note\.com|zenn|qiita/.test(src)) return "jpmedia";
      return "other";
    }
    hit("pv-" + day);
    var seen = null; try { seen = localStorage.getItem("epd-seen"); } catch (e) {}
    if (seen !== day) { hit("uv-" + day); try { localStorage.setItem("epd-seen", day); } catch (e) {} }
    hit("page-" + slug() + "-" + day);
    hit("ref-" + refBucket() + "-" + day);
    window.epdEvent = function (name) {
      var n = String(name || "").replace(/[^a-zA-Z0-9-]/g, "").slice(0, 20);
      if (n) hit("ev-" + n + "-" + day);
    };
  } catch (e) {}
})();
