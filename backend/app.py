from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles # Import this
import fitz  # PyMuPDF
from datetime import datetime
import base64
from io import BytesIO
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.utils import ImageReader

app = FastAPI()

# 1. CORS Setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_methods=["*"],
    allow_headers=["*"],
)

# 2. THE STORAGE
evaluations = []

@app.get("/history")
async def get_history():
    return evaluations

@app.post("/evaluate")
async def evaluate_resume(file: UploadFile = File(...)):
    pdf_content = await file.read()
    doc = fitz.open(stream=pdf_content, filetype="pdf")
    resume_text = "".join([page.get_text() for page in doc]).lower()
    
    target_skills = {
        "frontend": ["react", "tailwind", "javascript", "typescript", "nextjs"],
        "backend": ["fastapi", "python", "sql", "postgresql", "docker"],
        "tools": ["git", "github", "vscode", "postman"]
    }
    
    all_skills = [skill for sublist in target_skills.values() for skill in sublist]
    found_skills = [skill for skill in all_skills if skill in resume_text]
    score = int((len(found_skills) / len(all_skills)) * 60) + 40
    
    notes = f"Found {len(found_skills)} key skills: {', '.join(found_skills[:4])}..."
    
    new_record = {
        "id": len(evaluations) + 1,
        "filename": file.filename,
        "score": score,
        "date": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "status": "Completed",
        "notes": notes
    }
    evaluations.append(new_record)
    return new_record

@app.post("/sign-nda/{item_id}")
async def sign_nda(item_id: int, data: dict):
    try:
        raw_sig = data.get('signature', "")
        if "," in raw_sig:
            base64_str = raw_sig.split(",")[1]
        else:
            base64_str = raw_sig

        sig_bytes = BytesIO(base64.b64decode(base64_str))
        pdf_buffer = BytesIO()
        c = canvas.Canvas(pdf_buffer, pagesize=LETTER)
        c.setFont("Helvetica-Bold", 16)
        c.drawString(100, 750, "INTERNSHIP NON-DISCLOSURE AGREEMENT")
        c.setFont("Helvetica", 12)
        c.drawString(100, 720, f"This agreement confirms that the intern (ID: {item_id})")
        c.drawString(100, 705, "agrees to keep all company data confidential.")
        c.drawString(100, 600, "Signature:")
        
        c.drawImage(ImageReader(sig_bytes), 100, 500, width=200, height=80, mask='auto')
        c.drawString(100, 480, f"Date Signed: {datetime.now().strftime('%Y-%m-%d')}")
        c.save()
        
        # We save it with a 'static_' prefix to stay organized
        filename = f"signed_nda_{item_id}.pdf"
        with open(filename, "wb") as f:
            f.write(pdf_buffer.getvalue())
            
        for item in evaluations:
            if item['id'] == item_id:
                item['status'] = "Signed & Onboarded"
                break
                
        return {"message": "Success", "filename": filename}
        
    except Exception as e:
        print(f"CRITICAL ERROR: {e}")
        return {"error": str(e)}, 500

# 3. MOUNT LAST: This allows you to view PDFs at http://localhost:8000/signed_nda_1.pdf
# Keeping it as "/" is fine as long as it is at the VERY BOTTOM.
app.mount("/", StaticFiles(directory="./"), name="static")
