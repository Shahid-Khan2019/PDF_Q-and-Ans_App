---
title: Papertrail RAG API
emoji: 📚
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# Papertrail — PDF RAG API

FastAPI backend for PDF text extraction, chunking, Sentence Transformers embeddings, ChromaDB retrieval, and grounded answers from an OpenAI-compatible chat-completions provider.

Set `LLM_API_KEY` as a Hugging Face Space secret. Optional variables: `LLM_BASE_URL` (defaults to `https://api.openai.com/v1`), `LLM_MODEL` (defaults to `gpt-4o-mini`), `CORS_ORIGINS` (comma-separated browser origins; `*` is the demo default), and `CHROMA_PATH` (defaults to `/data/chroma` in the Docker image).
