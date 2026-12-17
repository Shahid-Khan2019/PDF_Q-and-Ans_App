---
title: Papertrail RAG API
emoji: 📚
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# PDF_Q-and-Ans_App — Papertrail PDF RAG Q&A

A small Retrieval-Augmented Generation project: upload PDFs, extract and chunk their text, embed the chunks, retrieve the most relevant passages with ChromaDB, then ask an OpenAI-compatible chat model for a cited answer grounded in those passages.

## Architecture

- **Frontend:** static HTML, CSS, and JavaScript, deployed to Vercel.
- **API:** FastAPI, deployed as a Docker Space on Hugging Face Spaces.
- **PDF parsing:** PyMuPDF. Scanned/image-only PDFs need OCR first.
- **Embeddings:** `sentence-transformers/all-MiniLM-L6-v2`.
- **Vector store:** ChromaDB, filtered by a browser-generated session ID.
- **Answer generation:** configurable OpenAI-compatible chat-completions API. The provider API key stays on the backend.

## Run locally

1. Install Python 3.11 or newer and Docker (Docker is only needed to match the Space deployment).
2. In a terminal at the project root, create and activate a virtual environment, then install backend dependencies from `backend/requirements.txt`.
3. Set `LLM_API_KEY` in your shell to an API key from your chosen OpenAI-compatible provider. Optionally set `LLM_BASE_URL` and `LLM_MODEL` if you use another provider/model. Do not put keys in frontend files.
4. Start the API from the `backend` directory with `uvicorn main:app --reload --port 7860`.
5. In another terminal, serve the project root as a static site, for example with `npx serve . -l 8080` (or the Live Server VS Code extension if already installed).
6. Open `http://localhost:8080`. `config.js` points to `http://localhost:7860` by default. Allow that origin through `CORS_ORIGINS` if you have changed the backend configuration.

The first upload downloads the embedding model; expect a slower first start. The starter accepts PDF files up to 20 MB and 500 pages. Documents are stored on the backend disk, separated by the session ID in the browser's local storage.

## Deploy the backend to Hugging Face Spaces

1. Create a new Space and select **Docker** as the SDK. The project root has the required `Dockerfile` and Hugging Face README metadata; that Dockerfile builds the API from `backend/`.
2. Push the project root contents to the Space's Git repository (in addition to the GitHub push described below). Alternatively, deploy only the contents of `backend/` as a separate Space repository; `backend/Dockerfile` and `backend/README.md` are also provided for that layout.
3. In Space **Settings → Variables and secrets**, add `LLM_API_KEY` as a secret. Add `LLM_MODEL` and `LLM_BASE_URL` as variables if you are not using the defaults. Never add the key to GitHub or the frontend.
4. Set `CORS_ORIGINS` to your exact Vercel production URL (and preview URL if needed), comma-separated. Use `*` only for a quick public demo; it is not access control.
5. Enable persistent storage for the Space if you need indexed PDFs to survive container restarts. Chroma is stored under `/data/chroma` in the image. Without persistent storage, Space restarts can erase the index.
6. Wait for the Space to build, then verify `https://<your-space-name>.hf.space/health` returns `{"status":"ok","service":"papertrail-rag"}`.

## Deploy the frontend to Vercel

1. Edit `config.js` and set `API_BASE_URL` to the Space URL, for example `https://<your-space-name>.hf.space` (no trailing slash).
2. Create a GitHub repository and push this project. Keep the frontend files at the repository root; the backend remains in `backend/`.
3. In Vercel, import the frontend repository. Leave the root directory at `./`; this is a static site and needs no build command. `vercel.json` configures the static output.
4. After the Vercel deployment finishes, set `CORS_ORIGINS` in the Space settings to the final Vercel URL and restart/rebuild the Space if requested.
5. Open the Vercel site, upload a small text-based PDF, and ask a question. Check that the answer includes source excerpts and that the browser's developer console has no CORS errors.

## GitHub push (you do this after reviewing)

1. Create a new empty GitHub repository (do not add a README if you plan to push this existing README).
2. In VS Code, open **Source Control**, initialize the repository if prompted, review the changed files, and commit them.
3. Add the GitHub repository as the remote and push the branch. VS Code can prompt you to sign in to GitHub. Keep all API keys out of commits.
4. If you choose a separate backend repository for Hugging Face, copy the contents of `backend/` to that repository's root and keep its `README.md` there for Space metadata.

## Important limitations

- This is a learning/demo starter, not a multi-tenant production service. Browser session IDs isolate retrieval in the UI but are not authentication. A public API can be called by anyone who knows its URL and can use your model-provider quota. Add authentication, rate limiting, and quotas before sharing widely.
- Keep provider credentials in Hugging Face Space secrets. A static frontend cannot safely hold secrets.
- Chroma data is local to the Space container unless persistent storage is enabled. This starter is optimized for one demo deployment, not high availability.
- PDF text extraction does not perform OCR; scanned PDFs return a helpful error.
- The first request may be slow while the embedding model downloads and loads.

## API

- `GET /health` — liveness check.
- `POST /upload` — multipart form fields `file` and `session_id`.
- `POST /query` — JSON body with `question`, `session_id`, and optional `top_k` (1–8).
