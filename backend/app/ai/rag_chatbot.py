import os
import pdfplumber
import chromadb
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction
from pathlib import Path
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

client     = Groq(api_key=os.getenv("GROQ_API_KEY"))
DOCS_DIR   = Path("C:/Users/Senth/OneDrive/Desktop/designathon-2026/docs") #modify it to your local path
CHROMA_DIR = Path("app/ai/vector_store/chroma")
CHUNK_SIZE    = 500
CHUNK_OVERLAP = 50
TOP_K         = 3
COLLECTION    = "intern_flow_docs"


# ─────────────────────────────
# CHROMA CLIENT
# ─────────────────────────────

def get_collection():
    chroma  = chromadb.PersistentClient(path=str(CHROMA_DIR))
    collection = chroma.get_or_create_collection(
        name=COLLECTION,
        embedding_function=DefaultEmbeddingFunction()  # no torch, no API
    )
    return collection


# ─────────────────────────────
# EXTRACT TEXT
# ─────────────────────────────

def extract_text(pdf_path: Path) -> str:
    text = ""
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n"
    return text.strip()


# ─────────────────────────────
# CHUNK TEXT
# ─────────────────────────────

def chunk_text(text: str, source: str) -> list[dict]:
    chunks = []
    start  = 0
    idx    = 0
    while start < len(text):
        chunk = text[start:start + CHUNK_SIZE].strip()
        if chunk:
            chunks.append({
                "id":     f"{source}_{idx}",
                "text":   chunk,
                "source": source
            })
            idx += 1
        start += CHUNK_SIZE - CHUNK_OVERLAP
    return chunks


# ─────────────────────────────
# BUILD INDEX
# ─────────────────────────────

def build_index():
    print("[RAG] Building index...")
    collection = get_collection()

    if collection.count() > 0:
        print(f"[RAG] Already indexed {collection.count()} chunks — skipping")
        return

    all_chunks = []
    for pdf_file in DOCS_DIR.glob("*.pdf"):
        print(f"[RAG] Processing: {pdf_file.name}")
        text   = extract_text(pdf_file)
        chunks = chunk_text(text, source=pdf_file.name)
        all_chunks.extend(chunks)

    if not all_chunks:
        raise ValueError("No PDFs found in docs/ folder")

    collection.add(
        ids       = [c["id"]     for c in all_chunks],
        documents = [c["text"]   for c in all_chunks],
        metadatas = [{"source": c["source"]} for c in all_chunks]
    )
    print(f"[RAG] Done — {len(all_chunks)} chunks indexed")


# ─────────────────────────────
# RETRIEVE
# ─────────────────────────────

def retrieve(query: str, collection) -> list[dict]:
    results = collection.query(
        query_texts = [query],
        n_results   = TOP_K,
        include     = ["documents", "metadatas", "distances"]
    )
    chunks = []
    for i in range(len(results["documents"][0])):
        chunks.append({
            "text":   results["documents"][0][i],
            "source": results["metadatas"][0][i]["source"],
        })
    return chunks


# ─────────────────────────────
# ANSWER
# ─────────────────────────────

def answer_question(query: str, chunks: list) -> str:
    context = "\n\n".join([
        f"[Source: {c['source']}]\n{c['text']}"
        for c in chunks
    ])

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {
                "role": "system",
                "content": "You are an HR assistant for Intern Flow. Answer only from the context provided. If not found say 'I dont have that information.'"
            },
            {
                "role": "user",
                "content": f"Context:\n{context}\n\nQuestion: {query}"
            }
        ],
        temperature=0.3,
        max_tokens=500,
    )
    return response.choices[0].message.content.strip()


# ─────────────────────────────
# STARTUP LOAD
# ─────────────────────────────

_collection = get_collection()


# ─────────────────────────────
# MAIN
# ─────────────────────────────

def chat(query: str) -> dict:
    retrieved = retrieve(query, _collection)
    answer    = answer_question(query, retrieved)
    return {
        "question": query,
        "answer":   answer,
        "sources":  list(set([c["source"] for c in retrieved]))
    }