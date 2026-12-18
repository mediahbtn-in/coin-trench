(() => {
  const $ = (sel) => document.querySelector(sel);

  /* ---------- Toast ---------- */
  const toast = $("#toast");
  let toastTimer;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2000);
  }

  /* ---------- Copy contract address ---------- */
  $("#copyCa").addEventListener("click", async () => {
    const ca = $("#ca").textContent.trim();
    try {
      await navigator.clipboard.writeText(ca);
      showToast("Contract address copied 🪖");
    } catch {
      showToast("Copy failed. Select it manually.");
    }
  });

  /* ---------- Footer year ---------- */
  $("#year").textContent = new Date().getFullYear();

  /* ---------- Count-up stat ---------- */
  const countEl = document.querySelector("[data-count]");
  const fmt = new Intl.NumberFormat("en-US");
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const target = Number(countEl.dataset.count);
      const start = performance.now();
      const dur = 1400;
      const tick = (now) => {
        const p = Math.min(1, (now - start) / dur);
        countEl.textContent = fmt.format(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      io.disconnect();
    });
  });
  io.observe(countEl);

  /* ---------- Jeet Test game ---------- */
  const canvas = $("#chart");
  const ctx = canvas.getContext("2d");
  const holdBtn = $("#holdBtn");
  const msg = $("#gameMsg");
  const priceEl = $("#price");
  const timeEl = $("#time");
  const bestEl = $("#best");
  const jeetCountEl = $("#jeetCount");

  const W = canvas.width;
  const H = canvas.height;
  const MAX_POINTS = 140;

  let best = 0;
  try { best = Number(localStorage.getItem("trench-best") || 0); } catch {}
  let jeets = 0;
  bestEl.textContent = best.toFixed(1) + "s";

  let state = "idle"; // idle | holding | over
  let points = [];
  let price = 1;
  let startTime = 0;
  let lastTick = 0;
  let raf = null;

  const JEET_LINES = [
    "You jeeted at {p}. It went 40x after. Classic.",
    "Paper hands detected at {p}. The trench remembers.",
    "Sold at {p}? Your grandkids will hear about this.",
    "{p} and out. Somebody get this jeeter a tissue 🧻",
  ];
  const HOLD_LINES = [
    "Chart is bleeding. Hold.",
    "Dev wallet moved?! (it didn't) Hold.",
    "Group chat is panicking. Hold.",
    "-40% candle. Feel nothing. Hold.",
    "Influencer says it's over. Hold.",
    "Green! Don't take profit yet. Hold.",
  ];

  function reset() {
    points = Array.from({ length: MAX_POINTS }, () => 1);
    price = 1;
  }

  function stepPrice(elapsed) {
    // Volatility ramps up the longer you hold.
    const vol = 0.03 + Math.min(0.12, elapsed * 0.006);
    const drift = Math.sin(elapsed * 0.9) * 0.01;
    let shock = 0;
    if (Math.random() < 0.04) shock = (Math.random() < 0.55 ? -1 : 1) * vol * 4;
    price *= 1 + drift + (Math.random() - 0.5) * vol + shock;
    price = Math.max(0.05, Math.min(price, 500));
    points.push(price);
    if (points.length > MAX_POINTS) points.shift();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let y = 0; y < H; y += 30) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const logs = points.map((p) => Math.log(p));
    let min = Math.min(...logs), max = Math.max(...logs);
    if (max - min < 0.5) { const mid = (max + min) / 2; min = mid - 0.25; max = mid + 0.25; }
    const pad = 50;
    const yOf = (v) => H - pad / 2 - ((v - min) / (max - min)) * (H - pad * 1.5);
    const step = W / (MAX_POINTS - 1);

    const up = price >= 1;
    const color = up ? "#b8ff3c" : "#ff4d3d";

    // area
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, up ? "rgba(184,255,60,0.35)" : "rgba(255,77,61,0.35)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath();
    logs.forEach((v, i) => (i ? ctx.lineTo(i * step, yOf(v)) : ctx.moveTo(0, yOf(v))));
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();

    // line
    ctx.beginPath();
    logs.forEach((v, i) => (i ? ctx.lineTo(i * step, yOf(v)) : ctx.moveTo(0, yOf(v))));
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.stroke();

    // entry line at 1x
    const entryY = yOf(0);
    if (entryY > 0 && entryY < H) {
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = "rgba(201,183,124,0.6)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, entryY); ctx.lineTo(W, entryY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(201,183,124,0.8)"; ctx.font = "12px Space Grotesk, sans-serif";
      ctx.fillText("entry", W - 40, entryY - 6);
    }

    // head dot
    const hx = (logs.length - 1) * step, hy = yOf(logs[logs.length - 1]);
    ctx.beginPath(); ctx.arc(hx - 4, hy, 6, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();

    priceEl.textContent = price.toFixed(2) + "x";
    priceEl.style.color = color;
  }

  function loop(now) {
    const elapsed = (now - startTime) / 1000;
    if (now - lastTick > 60) {
      stepPrice(elapsed);
      lastTick = now;
      if (Math.random() < 0.02) setMsg(HOLD_LINES[(Math.random() * HOLD_LINES.length) | 0], "");
    }
    timeEl.textContent = elapsed.toFixed(1) + "s";
    draw();
    raf = requestAnimationFrame(loop);
  }

  function setMsg(text, cls) {
    msg.textContent = text;
    msg.className = "game-msg" + (cls ? " " + cls : "");
  }

  function startHold() {
    if (state === "holding") return;
    state = "holding";
    holdBtn.classList.add("holding");
    holdBtn.textContent = "HOLDING… 💎🙌";
    reset();
    setMsg("You're in the trench. Don't let go.", "good");
    startTime = lastTick = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function endHold() {
    if (state !== "holding") return;
    state = "over";
    cancelAnimationFrame(raf);
    holdBtn.classList.remove("holding");
    holdBtn.textContent = "TRY AGAIN 💎";

    const held = (performance.now() - startTime) / 1000;
    jeets += 1;
    jeetCountEl.textContent = jeets;

    let line;
    if (held > best) {
      best = held;
      try { localStorage.setItem("trench-best", String(best)); } catch {}
      bestEl.textContent = best.toFixed(1) + "s";
      line = `New record: ${held.toFixed(1)}s. Still jeeted at ${price.toFixed(2)}x though.`;
    } else {
      line = JEET_LINES[(Math.random() * JEET_LINES.length) | 0].replace("{p}", price.toFixed(2) + "x");
    }
    setMsg(line, "bad");
    draw();
  }

  holdBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); holdBtn.setPointerCapture(e.pointerId); startHold(); });
  holdBtn.addEventListener("pointerup", endHold);
  holdBtn.addEventListener("pointercancel", endHold);
  holdBtn.addEventListener("contextmenu", (e) => e.preventDefault());

  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || e.repeat) return;
    const r = canvas.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return; // only when game is visible
    e.preventDefault();
    startHold();
  });
  document.addEventListener("keyup", (e) => { if (e.code === "Space") endHold(); });
  window.addEventListener("blur", endHold);

  reset();
  draw();
})();
