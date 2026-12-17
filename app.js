(() => {
  const apiBase = (window.APP_CONFIG?.API_BASE_URL || "").replace(/\/$/, "");
  const sessionKey = "papertrail-session-id";
  let sessionId = localStorage.getItem(sessionKey);
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    localStorage.setItem(sessionKey, sessionId);
  }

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
  const files = new Map();

  function setConnection(online, message) {
    connectionLabel.textContent = message;
    statusDot.classList.toggle("online", online);
    statusDot.classList.toggle("offline", !online);
  }

  async function checkHealth() {
    try {
      const response = await fetch(`${apiBase}/health`);
      if (!response.ok) throw new Error("Backend unavailable");
      setConnection(true, "API connected");
    } catch {
      setConnection(false, "API not connected");
    }
  }

  function updateDocuments() {
    documentList.replaceChildren();
    for (const [name, chunks] of files) {
      const item = document.createElement("li");
      const icon = document.createElement("span");
      icon.className = "pdf-icon";
      icon.textContent = "PDF";
      const label = document.createElement("span");
      label.className = "document-name";
      label.textContent = name;
      label.title = `${name} · ${chunks} text chunks`;
      item.append(icon, label);
      documentList.append(item);
    }
    countBadge.textContent = String(files.size);
    documentEmpty.hidden = files.size > 0;
  }

  function showUploadStatus(message, isError = false) {
    uploadStatus.textContent = message;
    uploadStatus.classList.toggle("error", isError);
  }

  chooseFiles.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const selected = [...fileInput.files];
    fileInput.value = "";
    for (const file of selected) {
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        showUploadStatus(`${file.name}: select a PDF file.`, true);
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        showUploadStatus(`${file.name}: the maximum file size is 20 MB.`, true);
        continue;
      }
      showUploadStatus(`Reading ${file.name}…`);
      const body = new FormData();
      body.append("file", file);
      body.append("session_id", sessionId);
      try {
        const response = await fetch(`${apiBase}/upload`, { method: "POST", body });
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || "Upload failed.");
        files.set(file.name, result.chunks_added);
        updateDocuments();
        showUploadStatus(`${file.name} is ready to query.`);
      } catch (error) {
        showUploadStatus(error.message || "Could not upload this PDF.", true);
      }
    }
  });

  function addMessage(role, text, sources = []) {
    const template = document.querySelector("#message-template");
    const message = template.content.firstElementChild.cloneNode(true);
    message.classList.add(role);
    message.querySelector(".message-avatar").textContent = role === "assistant" ? "P" : "Y";
    message.querySelector(".message-label").textContent = role === "assistant" ? "PAPERTRAIL" : "YOU";
    const textElement = message.querySelector(".message-text");
    textElement.textContent = text;
    if (role === "assistant" && text === "Thinking…") textElement.classList.add("typing");
    const sourceList = message.querySelector(".sources");
    for (const source of sources) {
      const card = document.createElement("div");
      card.className = "source-card";
      const title = document.createElement("div");
      title.className = "source-title";
      title.textContent = `${source.source}${source.page ? ` · page ${source.page}` : ""}`;
      const excerpt = document.createElement("div");
      excerpt.className = "source-excerpt";
      excerpt.textContent = source.text;
      card.append(title, excerpt);
      sourceList.append(card);
    }
    conversation.append(message);
    return message;
  }

  async function ask(question) {
    if (!question.trim()) return;
    intro.hidden = true;
    addMessage("user", question.trim());
    questionInput.value = "";
    questionInput.style.height = "auto";
    const pending = addMessage("assistant", "Thinking…");
    sendButton.disabled = true;
    try {
      const response = await fetch(`${apiBase}/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.trim(), session_id: sessionId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Could not answer that question.");
      pending.remove();
      addMessage("assistant", result.answer, result.sources || []);
    } catch (error) {
      pending.remove();
      addMessage("assistant", error.message || "Could not reach the API. Check the backend connection.");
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

  checkHealth();
  updateDocuments();
})();
