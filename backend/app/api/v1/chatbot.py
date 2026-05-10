from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.ai.rag_chatbot import chat, build_index

router = APIRouter()

class ChatRequest(BaseModel):
    question: str

@router.post("/chat")
def ask(request: ChatRequest):
    if not request.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty")
    try:
        result = chat(request.question)
        return {"status": "success", "data": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/build-index")
def build():
    try:
        build_index()
        return {"status": "success", "message": "Index built successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))