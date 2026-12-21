// Injected into every page during capture. Draws the cursor, click ripples, lower-third captions, highlight boxes and zoom.
(() => {
  if (window.__srInit) return;
  window.__srInit = true;
  const CSS = `
  #sr-root{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:var(--font-geist),system-ui,sans-serif}
  #sr-cursor{position:fixed;left:0;top:0;width:30px;height:30px;margin:-3px 0 0 -3px;filter:drop-shadow(0 3px 8px rgba(0,0,0,.55)) drop-shadow(0 0 10px rgba(230,30,60,.55));transition:none;will-change:transform}
  .sr-ripple{position:fixed;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:2px solid #ff4a63;background:rgba(230,30,60,.28);animation:sr-rip .65s ease-out forwards}
  @keyframes sr-rip{from{transform:scale(.4);opacity:.95}to{transform:scale(3.6);opacity:0}}
  #sr-cap{position:fixed;left:44px;bottom:44px;max-width:62%;display:flex;gap:14px;align-items:stretch;opacity:0;transform:translateY(22px);transition:opacity .45s cubic-bezier(.2,.8,.2,1),transform .45s cubic-bezier(.2,.8,.2,1)}
  #sr-cap.on{opacity:1;transform:none}
  #sr-cap i{width:5px;border-radius:3px;background:linear-gradient(#ff4a63,#c8102e);box-shadow:0 0 16px rgba(230,30,60,.7)}
  #sr-cap div{padding:14px 22px;border-radius:14px;background:rgba(12,10,12,.82);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.1);box-shadow:0 14px 40px rgba(0,0,0,.5)}
  #sr-cap small{display:block;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#ff6b80;font-weight:600;margin-bottom:4px}
  #sr-cap b{display:block;font-size:26px;line-height:1.22;font-weight:600;color:#fff;letter-spacing:-.01em}
  #sr-hl{position:fixed;border-radius:12px;border:3px solid #ff4a63;box-shadow:0 0 0 6px rgba(230,30,60,.18),0 0 34px rgba(230,30,60,.55);opacity:0;transition:opacity .35s,left .45s cubic-bezier(.4,0,.2,1),top .45s cubic-bezier(.4,0,.2,1),width .45s cubic-bezier(.4,0,.2,1),height .45s cubic-bezier(.4,0,.2,1);animation:sr-pulse 1.6s ease-in-out infinite}
  #sr-hl.on{opacity:1}
  @keyframes sr-pulse{50%{box-shadow:0 0 0 12px rgba(230,30,60,.08),0 0 48px rgba(230,30,60,.7)}}
  #sr-arrow{position:fixed;width:46px;height:46px;opacity:0;transition:opacity .35s,left .45s,top .45s;filter:drop-shadow(0 0 10px rgba(230,30,60,.8));animation:sr-bob 1s ease-in-out infinite}
  #sr-arrow.on{opacity:1}
  @keyframes sr-bob{50%{transform:translate(-8px,-8px)}}
  body{transition:transform var(--sr-zms,900ms) cubic-bezier(.4,0,.2,1)}
  `;
  const arrowSvg = '<svg viewBox="0 0 48 48" width="46" height="46"><path d="M6 6 L40 24 L24 28 L20 42 Z" fill="#ff4a63" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>';
  const curSvg = '<svg viewBox="0 0 30 30" width="30" height="30"><path d="M3 2 L3 22 L8.3 17.2 L12 26 L15.6 24.4 L12 15.8 L19.5 15.6 Z" fill="#fff" stroke="#141014" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  function init() {
    if (document.getElementById("sr-root")) return;
    const st = document.createElement("style"); st.textContent = CSS; document.documentElement.appendChild(st);
    const root = document.createElement("div"); root.id = "sr-root";
    root.innerHTML = `<div id="sr-hl"></div><div id="sr-arrow">${arrowSvg}</div><div id="sr-cap"><i></i><div><small></small><b></b></div></div><div id="sr-cursor">${curSvg}</div>`;
    document.documentElement.appendChild(root);
    const cur = root.querySelector("#sr-cursor");
    const saved = JSON.parse(sessionStorage.getItem("__srPos") || "[900,500]");
    const place = (x, y) => { cur.style.transform = `translate(${x}px,${y}px)`; window.__srX = x; window.__srY = y; };
    place(saved[0], saved[1]);
    addEventListener("mousemove", (e) => { place(e.clientX, e.clientY); sessionStorage.setItem("__srPos", JSON.stringify([e.clientX, e.clientY])); }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div"); r.className = "sr-ripple"; r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px";
      root.appendChild(r); setTimeout(() => r.remove(), 800);
    }, true);
    window.__srCaption = (label, text) => {
      const c = root.querySelector("#sr-cap"); c.classList.remove("on");
      if (!text) return;
      setTimeout(() => { c.querySelector("small").textContent = label || ""; c.querySelector("small").style.display = label ? "block" : "none"; c.querySelector("b").textContent = text; c.classList.add("on"); }, 260);
    };
    window.__srHL = (r, arrow) => {
      const h = root.querySelector("#sr-hl"), a = root.querySelector("#sr-arrow");
      if (!r) { h.classList.remove("on"); a.classList.remove("on"); return; }
      const pad = 8; h.style.left = r.x - pad + "px"; h.style.top = r.y - pad + "px"; h.style.width = r.w + pad * 2 + "px"; h.style.height = r.h + pad * 2 + "px"; h.classList.add("on");
      if (arrow) { a.style.left = r.x + r.w + 14 + "px"; a.style.top = r.y + r.h / 2 - 6 + "px"; a.style.transform = ""; a.classList.add("on"); } else a.classList.remove("on");
    };
    window.__srZoom = (cx, cy, s, ms) => {
      document.documentElement.style.setProperty("--sr-zms", (ms || 900) + "ms");
      document.body.style.transformOrigin = `${cx}px ${cy}px`; document.body.style.transform = s === 1 ? "none" : `scale(${s})`;
    };
  }
  if (document.documentElement) init(); else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); init(); } }).observe(document, { childList: true });
  document.addEventListener("DOMContentLoaded", init);
})();
