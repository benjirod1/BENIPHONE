// Shared by all three pages: live updates from the server plus a local countdown.
const $ = (id) => document.getElementById(id);
const text = (id, s) => { const n = $(id); if (n.textContent !== String(s)) n.textContent = s; };

function live(render, query = '', events = {}) {
  let es, latest, deadline = null, lastSeen = 0;
  const offline = (on) => document.body.classList.toggle('offline', on);
  const connect = () => {
    es?.close();
    es = new EventSource('/events' + query);
    es.onmessage = (e) => {
      latest = JSON.parse(e.data);
      deadline = latest.remainingMs === null ? null : performance.now() + latest.remainingMs;
      lastSeen = Date.now();
      offline(false);
      document.body.dataset.phase = latest.phase;
      render(latest);
      tick();
    };
    for (const [name, fn] of Object.entries(events)) es.addEventListener(name, (e) => fn(e.data));
    es.onerror = () => { offline(true); if (es.readyState === EventSource.CLOSED) setTimeout(connect, 2000); };
  };
  const tick = () => {
    const s = deadline === null ? null : Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
    const n = $('timer');
    if (n) { n.hidden = s === null; if (s !== null) n.textContent = s; }
  };
  setInterval(tick, 200);
  // Phones drop the connection when locked; reconnect as soon as they wake.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastSeen > 3000) connect(); });
  connect();
  return () => latest;
}
