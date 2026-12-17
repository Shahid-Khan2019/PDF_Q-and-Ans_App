const $ = (id) => document.getElementById(id);
let docId = null;

function add(parent, tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  parent.appendChild(el);
  return el;
}

async function api(path, options) {
  const res = await fetch(API_URL + path, options).catch(() => {
    throw new Error("Cannot reach the server. It may be waking up; retry in a minute.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed.");
  return data;
}

function ready(on) { $("q").disabled = $("send").disabled = !on; }

$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  ready(false);
  docId = null;
  $("chat").textContent = "";
  $("status").textContent = "Reading and indexing… the first request can take a minute.";
  const body = new FormData();
  body.append("file", file);
  try {
    const d = await api("/upload", { method: "POST", body });
    docId = d.doc_id;
    $("status").textContent = `Ready: ${d.pages} pages, ${d.chunks} chunks.`;
    ready(true);
  } catch (e) {
    $("status").textContent = e.message;
  }
  $("file").value = "";
};

async function ask() {
  const question = $("q").value.trim();
  if (!question || !docId) return;
  $("q").value = "";
  ready(false);
  add($("chat"), "p", question, "question");
  const box = add($("chat"), "div", "Searching the document…", "answer");
  try {
    const d = await api("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doc_id: docId, question }),
    });
    box.textContent = d.answer;
    const det = add($("chat"), "details", "");
    add(det, "summary", "Source passages");
    d.sources.forEach((s) => add(det, "p", `Page ${s.page}: ${s.text}`));
  } catch (e) {
    box.textContent = e.message;
  }
  ready(true);
}

$("send").onclick = ask;
$("q").onkeydown = (e) => { if (e.key === "Enter") ask(); };
