import * as pdfjs from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 500;
const CHUNK_SIZE = 1100;
const CHUNK_OVERLAP = 180;
const EMBEDDING_BATCH_SIZE = 8;

const fileInput = document.querySelector("#file-input");
const chooseFiles = document.querySelector("#choose-files");
const uploadStatus = document.querySelector("#upload-status");
const documentList = document.querySelector("#document-list");
const documentEmpty = document.querySelector("#document-empty");
const countBadge = document.querySelector("#document-count");
const connectionLabel = document.querySelector("#connection-label");
const statusDot = document.querySelector(".status-dot");
const questionForm = document.querySelector("#question-form");
const questionInput = document.querySelector("#question-input");
const conversation = document.querySelector("#conversation");
const intro = document.querySelector("#intro");
const sendButton = questionForm.querySelector("button[type='submit']");
const documents = new Map();
let embedderPromise;
let transformersPromise;

function setModelStatus(ready, message) {
  connectionLabel.textContent = message;
  statusDot.classList.toggle("online", ready);
  statusDot.classList.remove("offline");
}

function showUploadStatus(message, isError = false) {
  uploadStatus.textContent = message;
  uploadStatus.classList.toggle("error", isError);
}

function getEmbedder() {
  if (!embedderPromise) {
    setModelStatus(false, "Loading local embedding model…");
    transformersPromise ??= import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
    embedderPromise = transformersPromise.then(({ pipeline, env }) => {
      env.allowLocalModels = false;
      return pipeline("feature-extraction", EMBEDDING_MODEL, {
      dtype: "q8",
      progress_callback(info) {
        if (info.status === "progress" && Number.isFinite(info.progress)) {
          setModelStatus(false, `Downloading model ${Math.round(info.progress)}%`);
        }
      },
      });
    }).then((model) => {
      setModelStatus(true, "Local model ready");
      return model;
    }).catch((error) => {
      embedderPromise = undefined;
      transformersPromise = undefined;
      setModelStatus(false, "Local model unavailable");
      throw new Error(`Could not load the browser embedding model. Check your internet connection and try again. ${error.message}`);
    });
  }
  return embedderPromise;
}

function splitText(text) {
  const normalized = text.replace(/\s+/g, " ").trim();
  const chunks = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + CHUNK_SIZE, normalized.length);
    if (end < normalized.length) {
      const boundary = normalized.lastIndexOf(" ", end);
      if (boundary > start + CHUNK_SIZE / 2) end = boundary;
    }
    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return chunks;
}

async function extractPdf(file) {
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  if (pdf.numPages > MAX_PDF_PAGES) {
    await pdf.destroy();
    throw new Error(`PDFs are limited to ${MAX_PDF_PAGES} pages.`);
  }
  const pages = [];
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      showUploadStatus(`Reading ${file.name} · page ${pageNumber} of ${pdf.numPages}…`);
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .filter((item) => "str" in item)
        .map((item) => `${item.str}${item.hasEOL ? "\n" : " "}`)
        .join("")
        .trim();
      if (text) pages.push({ page: pageNumber, text });
      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }
  return pages;
}

async function embedTexts(texts, embedder) {
  const vectors = [];
  for (let index = 0; index < texts.length; index += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(index, index + EMBEDDING_BATCH_SIZE);
    const output = await embedder(batch, { pooling: "mean", normalize: true });
    vectors.push(...output.tolist());
    showUploadStatus(`Embedding chunks · ${Math.min(index + batch.length, texts.length)} of ${texts.length}…`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return vectors;
}

function updateDocuments() {
  documentList.replaceChildren();
  for (const [id, pdfDocument] of documents) {
    const item = document.createElement("li");
    const icon = document.createElement("span");
    icon.className = "pdf-icon";
    icon.textContent = "PDF";
    const label = document.createElement("span");
    label.className = "document-name";
    label.textContent = pdfDocument.name;
    label.title = `${pdfDocument.name} · ${pdfDocument.chunks.length} text chunks`;
    const removeButton = document.createElement("button");
    removeButton.className = "remove-document";
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Remove ${pdfDocument.name}`);
    removeButton.textContent = "×";
    removeButton.addEventListener("click", () => {
      documents.delete(id);
      updateDocuments();
      showUploadStatus(`Removed ${pdfDocument.name} from this tab.`);
    });
    item.append(icon, label, removeButton);
    documentList.append(item);
  }
  countBadge.textContent = String(documents.size);
  documentEmpty.hidden = documents.size > 0;
}

chooseFiles.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", async () => {
  const selectedFiles = [...fileInput.files];
  fileInput.value = "";
  for (const file of selectedFiles) {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      showUploadStatus(`${file.name}: select a PDF file.`, true);
      continue;
    }
    if (file.size > MAX_FILE_BYTES) {
      showUploadStatus(`${file.name}: the maximum file size is 20 MB.`, true);
      continue;
    }
    try {
      const pages = await extractPdf(file);
      if (!pages.length) throw new Error("No selectable text was found. Scanned PDFs need OCR before they can be searched.");
      const embedder = await getEmbedder();
      const chunks = pages.flatMap(({ page, text }) => splitText(text).map((chunk) => ({ source: file.name, page, text: chunk })));
      const vectors = await embedTexts(chunks.map((chunk) => chunk.text), embedder);
      const id = crypto.randomUUID();
      documents.set(id, { id, name: file.name, chunks: chunks.map((chunk, index) => ({ ...chunk, vector: vectors[index] })) });
      updateDocuments();
      showUploadStatus(`${file.name} is ready · ${chunks.length} chunks indexed in this tab.`);
    } catch (error) {
      showUploadStatus(error.message || `Could not read ${file.name}.`, true);
    }
  }
});

function addMessage(role, text, sources = []) {
  const template = document.querySelector("#message-template");
  const message = template.content.firstElementChild.cloneNode(true);
  message.classList.add(role);
  message.querySelector(".message-avatar").textContent = role === "assistant" ? "P" : "Y";
  message.querySelector(".message-label").textContent = role === "assistant" ? "PAPERTRAIL · LOCAL" : "YOU";
  const textElement = message.querySelector(".message-text");
  textElement.textContent = text;
  if (role === "assistant" && text === "Searching your documents…") textElement.classList.add("typing");
  const sourceList = message.querySelector(".sources");
  for (const source of sources) {
    const card = document.createElement("div");
    card.className = "source-card";
    const title = document.createElement("div");
    title.className = "source-title";
    title.textContent = `${source.source} · page ${source.page}`;
    const excerpt = document.createElement("div");
    excerpt.className = "source-excerpt";
    excerpt.textContent = source.text;
    card.append(title, excerpt);
    sourceList.append(card);
  }
  conversation.append(message);
  return message;
}

function dotProduct(left, right) {
  let score = 0;
  for (let index = 0; index < left.length; index += 1) score += left[index] * right[index];
  return score;
}

function tokenize(text) {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []);
}

function rankSentences(question, passages) {
  const queryTerms = tokenize(question);
  const candidates = [];
  for (const passage of passages) {
    for (const sentence of passage.text.match(/[^.!?]+[.!?]?/g) || [passage.text]) {
      const clean = sentence.trim();
      if (clean.length < 35) continue;
      const terms = tokenize(clean);
      let matched = 0;
      for (const term of queryTerms) if (terms.has(term)) matched += 1;
      const lexicalScore = matched / Math.max(queryTerms.size, 1);
      candidates.push({ ...passage, text: clean, score: passage.score * 0.7 + lexicalScore * 0.3 });
    }
  }
  const selected = [];
  for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
    if (selected.every((item) => item.text !== candidate.text) && selected.length < 3) selected.push(candidate);
  }
  return selected;
}

async function ask(question) {
  if (!question.trim()) return;
  if (!documents.size) {
    showUploadStatus("Add a text-based PDF before asking a question.", true);
    return;
  }
  intro.hidden = true;
  addMessage("user", question.trim());
  questionInput.value = "";
  questionInput.style.height = "auto";
  const pending = addMessage("assistant", "Searching your documents…");
  sendButton.disabled = true;
  try {
    const embedder = await getEmbedder();
    const output = await embedder(question.trim(), { pooling: "mean", normalize: true });
    const queryVector = output.tolist()[0];
    const ranked = [];
    for (const pdfDocument of documents.values()) {
      for (const chunk of pdfDocument.chunks) ranked.push({ ...chunk, score: dotProduct(queryVector, chunk.vector) });
    }
    const retrieved = ranked.sort((a, b) => b.score - a.score).slice(0, 5);
    const answers = rankSentences(question, retrieved);
    pending.remove();
    if (!answers.length) {
      addMessage("assistant", "I couldn't find a clear answer in the indexed text. Try rephrasing the question or checking the source pages.", retrieved.slice(0, 3));
    } else {
      const answer = answers.map((item) => `“${item.text}” [${item.source}, page ${item.page}]`).join("\n\n");
      addMessage("assistant", answer, retrieved.slice(0, 3));
    }
  } catch (error) {
    pending.remove();
    addMessage("assistant", error.message || "Could not search the local document index.");
  } finally {
    sendButton.disabled = false;
    questionInput.focus();
    conversation.scrollIntoView({ behavior: "smooth", block: "end" });
  }
}

questionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  ask(questionInput.value);
});
questionInput.addEventListener("input", () => {
  questionInput.style.height = "auto";
  questionInput.style.height = `${Math.min(questionInput.scrollHeight, 140)}px`;
});
document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => ask(button.dataset.question || ""));
});
updateDocuments();
