import os
import uuid
import shutil
from fastapi import APIRouter, UploadFile, File, HTTPException
from app.ai.resume_parser import parse_resume

router = APIRouter()

UPLOAD_DIR = "temp_resumes"
os.makedirs(UPLOAD_DIR, exist_ok=True)

ALLOWED_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
]

@router.post("/parse-resume")
async def parse_resume_endpoint(file: UploadFile = File(...)):

    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only PDF and DOCX files are supported"
        )

    ext = ".pdf" if "pdf" in file.content_type else ".docx"
    temp_path = os.path.join(UPLOAD_DIR, f"{uuid.uuid4()}{ext}")

    with open(temp_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        result = parse_resume(temp_path)
        return {"status": "success", "data": result}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)