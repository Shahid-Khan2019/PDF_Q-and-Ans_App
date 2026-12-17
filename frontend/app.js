const $ = (id) => document.getElementById(id);
const chips = [...document.querySelectorAll("#chips button")];
let docId = null, busy = false;

function add(parent, tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  parent.appendChild(el);
  return el;
}

async function api(path, options) {
  const res = await fetch(API_URL + path, options).catch(() => {
    throw new Error("Cannot reach the server. It may be waking up, so retry in a minute.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed. Try again.");
  return data;
}

function ready(on) { [$("q"), $("send"), ...chips].forEach((el) => (el.disabled = !on)); }
function status(text, cls = "") { $("status").textContent = text; $("status").className = cls; }

async function upload(file) {
  if (!file || busy) return;
  if (!file.name.toLowerCase().endsWith(".pdf")) return status("That is not a PDF. Choose a .pdf file.", "bad");
  busy = true;
  docId = null;
  ready(false);
  $("chat").textContent = "";
  $("name").textContent = file.name;
  $("drop").classList.add("busy");
  status("Reading your document. This can take a minute.");
  const body = new FormData();
  body.append("file", file);
  try {
    const d = await api("/upload", { method: "POST", body });
    docId = d.doc_id;
    status(`Ready: ${d.pages} pages, ${d.chunks} passages indexed.`, "ok");
    add($("chat"), "p", "Your document is ready. Pick a question below or type your own.", "empty");
    ready(true);
  } catch (e) {
    status(e.message, "bad");
  }
  $("drop").classList.remove("busy");
  $("file").value = "";
  busy = false;
}

// Shows **bold** text without ever inserting HTML from the model.
function write(box, text) {
  box.textContent = "";
  text.split("**").forEach((part, i) => add(box, i % 2 ? "strong" : "span", part));
}

async function ask(question) {
  question = question.trim();
  if (!question || !docId || busy) return;
  busy = true;
  ready(false);
  $("q").value = "";
  $("chat").querySelector(".empty")?.remove();
  const asked = add($("chat"), "p", question, "question");
  const box = add($("chat"), "div", "Searching your document…", "answer thinking");
  asked.scrollIntoView({ block: "nearest" });
  try {
    const d = await api("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doc_id: docId, question }),
    });
    write(box, d.answer);
    const pages = add($("chat"), "div", "", "pages");
    d.sources.forEach((s) => {
      const det = add(pages, "details", "");
      add(det, "summary", `Page ${s.page}`);
      add(det, "p", s.text);
    });
  } catch (e) {
    box.textContent = e.message;
  }
  box.classList.remove("thinking");
  $("chat").scrollTop = asked.offsetTop - $("chat").offsetTop;
  busy = false;
  ready(true);
}

$("file").onchange = () => upload($("file").files[0]);
["dragover", "dragleave", "drop"].forEach((type) =>
  $("drop").addEventListener(type, (e) => {
    e.preventDefault();
    $("drop").classList.toggle("over", type === "dragover");
    if (type === "drop") upload(e.dataTransfer.files[0]);
  })
);
$("send").onclick = () => ask($("q").value);
$("q").onkeydown = (e) => { if (e.key === "Enter") ask($("q").value); };
chips.forEach((c) => (c.onclick = () => ask(c.textContent)));
