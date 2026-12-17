// Visual effects only. app.js handles upload and questions.
(() => {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sheet = document.getElementById("drop");
  const steps = document.querySelectorAll("#steps li");
  const step = (n) => steps.forEach((li, i) => li.classList.toggle("on", i === n));

  function burst(el, count) {
    if (calm) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const bit = document.body.appendChild(document.createElement("i"));
      bit.className = "bit";
      bit.style.left = r.left + r.width / 2 + "px";
      bit.style.top = r.top + r.height / 2 + "px";
      bit.style.background = ["#ffe600", "#ff2e93", "#2ff3e0", "#7b3fff"][i % 4];
      const x = (Math.random() - 0.5) * 420, y = (Math.random() - 0.7) * 380;
      bit.animate(
        [{ transform: "none", opacity: 1 },
         { transform: `translate(${x}px,${y}px) rotate(${x * 3}deg)`, opacity: 1, offset: 0.6 },
         { transform: `translate(${x * 1.2}px,${y + 260}px) rotate(${x * 5}deg)`, opacity: 0 }],
        { duration: 1100 + Math.random() * 500, easing: "ease-out" }
      ).onfinish = () => bit.remove();
    }
  }

  addEventListener("pointermove", (e) => {
    document.body.style.setProperty("--x", e.clientX + "px");
    document.body.style.setProperty("--y", e.clientY + "px");
  });
  sheet.addEventListener("pointermove", (e) => {
    if (calm) return;
    const r = sheet.getBoundingClientRect();
    sheet.style.setProperty("--ry", ((e.clientX - r.left) / r.width - 0.5) * 16 + "deg");
    sheet.style.setProperty("--rx", (0.5 - (e.clientY - r.top) / r.height) * 16 + "deg");
  });
  sheet.addEventListener("pointerleave", () => {
    sheet.style.setProperty("--rx", "0deg");
    sheet.style.setProperty("--ry", "0deg");
  });
  addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    const dot = b.appendChild(document.createElement("span"));
    dot.className = "ripple";
    dot.style.left = e.clientX - r.left + "px";
    dot.style.top = e.clientY - r.top + "px";
    setTimeout(() => dot.remove(), 600);
  });

  // Celebrate each step as the page changes.
  const status = document.getElementById("status");
  new MutationObserver(() => {
    if (status.className === "ok") { step(1); burst(sheet, 70); }
    else step(0);
  }).observe(status, { childList: true, attributes: true });
  new MutationObserver((changes) => {
    for (const c of changes) for (const n of c.addedNodes) {
      if (n.className === "pages") { step(2); burst(document.getElementById("send"), 30); }
    }
  }).observe(document.getElementById("chat"), { childList: true });
})();
