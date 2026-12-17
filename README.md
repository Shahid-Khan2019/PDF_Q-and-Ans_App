# PDF Q&A (RAG)
PDF -> text (pypdf) -> chunks (1000 chars, 150 overlap) -> Gemini embeddings -> ChromaDB -> top 4 chunks -> Gemini answer.

## Run locally
    cd backend
    pip install -r requirements.txt
    export GEMINI_API_KEY=your_key      # PowerShell: $env:GEMINI_API_KEY="your_key"
    uvicorn main:app --port 8000
In another terminal:
    cd frontend
    python -m http.server 5500
Open http://localhost:5500

## Deploy
Backend on Render (free): root directory `backend`, build `pip install -r requirements.txt`,
start `uvicorn main:app --host 0.0.0.0 --port $PORT`, env `GEMINI_API_KEY`, `PYTHON_VERSION=3.12.8`.

Frontend on Vercel: root directory `frontend`, preset Other. Set the Render URL in `frontend/config.js`.

## Limits
Indexed PDFs are held in memory and lost on restart. Text PDFs only. Don't upload private documents.
