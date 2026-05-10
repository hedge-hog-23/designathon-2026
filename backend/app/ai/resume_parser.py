import re
import json
import os
import spacy
import pdfplumber
from docx import Document
from pathlib import Path
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

nlp = spacy.load("en_core_web_sm")
client = Groq(api_key=os.getenv("GROQ_API_KEY"))


# ─────────────────────────────
# STEP 1 — EXTRACT RAW TEXT
# ─────────────────────────────

def extract_text(file_path: str) -> str:
    path = Path(file_path)

    if path.suffix.lower() == ".pdf":
        text = ""
        with pdfplumber.open(file_path) as pdf:
            for page in pdf.pages:
                words = page.extract_words(x_tolerance=3, y_tolerance=3)
                words.sort(key=lambda w: (round(w["top"] / 10), w["x0"]))
                line = " ".join([w["text"] for w in words])
                text += line + "\n"
        return text.strip()

    elif path.suffix.lower() in [".docx", ".doc"]:
        doc = Document(file_path)
        return "\n".join([p.text for p in doc.paragraphs if p.text.strip()])

    else:
        raise ValueError(f"Unsupported file type: {path.suffix}")


# ─────────────────────────────
# STEP 2 — EXTRACT PII LOCALLY
# ─────────────────────────────
def extract_pii(text: str) -> dict:
    first_lines = "\n".join(text.split("\n")[:10])
    doc = nlp(first_lines)

    # Name: only letters and spaces, stop at first number
    name = None
    for ent in doc.ents:
        if ent.label_ == "PERSON":
            cleaned = re.match(r"^[a-zA-Z\s]+", ent.text)
            if cleaned:
                name = cleaned.group(0).strip()
                break

    # Email
    email = re.search(r"[\w\.-]+@[\w\.-]+\.\w+", text)

    # Phone: starts with 6,7,8,9 — 10 digits, +91 optional
    phone = None
    phone_match = re.search(r"(\+91[\s\-]?)?([6-9]\d{9})", text)
    if phone_match:
        prefix, number = phone_match.group(1), phone_match.group(2)
        phone = f"+91{number}" if prefix else number

    return {
        "name":  name,
        "email": email.group(0) if email else None,
        "phone": phone,
    }

# ─────────────────────────────
# STEP 3 — STRIP PII FROM TEXT
# ─────────────────────────────

def strip_pii(text: str, pii: dict) -> str:
    cleaned = text
    for value in pii.values():
        if value:
            cleaned = cleaned.replace(value, "[REDACTED]")
    return cleaned


# ─────────────────────────────
# STEP 4 — SEND TO GROQ
# ─────────────────────────────

def extract_structure_via_groq(clean_text: str) -> dict:
    prompt = f"""
You are a resume parser. Extract structured data from the resume text below.
Return ONLY a valid JSON object. No explanation, no markdown, no extra text.

Resume:
{clean_text}

Return exactly this structure:
{{
  "skills": [],
  "education": [
    {{
      "degree": "",
      "field": "",
      "institution": "",
      "start_year": "",
      "end_year": "",
      "grade": ""
    }}
  ],
  "experience": [
    {{
      "role": "",
      "company": "",
      "duration": "",
      "description": ""
    }}
  ],
  "projects": [
    {{
      "title": "",
      "description": "",
      "technologies": []
    }}
  ],
  "summary": "",
  "certifications": [],
  "role suggestions": []
}}
"""

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {
                "role": "system",
                "content": "You are a precise resume parser. Return valid JSON only."
            },
            {
                "role": "user",
                "content": prompt
            }
        ],
        temperature=0,
        max_tokens=1500,
    )

    raw = response.choices[0].message.content

    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        clean = raw.replace("```json", "").replace("```", "").strip()
        return json.loads(clean)


# ─────────────────────────────
# STEP 5 — FULL PIPELINE
# ─────────────────────────────

def parse_resume(file_path: str) -> dict:
    raw_text  = extract_text(file_path)
    pii       = extract_pii(raw_text)
    clean     = strip_pii(raw_text, pii)
    structured = extract_structure_via_groq(clean)

    return {
        "personal": {
            "name":  pii.get("name"),
            "email": pii.get("email"),
            "phone": pii.get("phone"),
        },
        "skills":         structured.get("skills", []),
        "education":      structured.get("education", []),
        "experience":     structured.get("experience", []),
        "projects":       structured.get("projects", []),
        "summary":        structured.get("summary", ""),
        "certifications": structured.get("certifications", []),
        "role_suggestions": structured.get("role suggestions", []),
    }