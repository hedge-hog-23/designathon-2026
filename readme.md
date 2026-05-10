folder structure :

intern-flow/
│
├── frontend/                          
│   ├── src/
│   │   ├── components/
│   │   │   ├── Sidebar.tsx
│   │   │   ├── Navbar.tsx
│   │   │   ├── ReferralForm.tsx
│   │   │   ├── JoiningForm.tsx
│   │   │   ├── NDASign.tsx
│   │   │   ├── EmailComposer.tsx
│   │   │   └── PolicyChatbot.tsx
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Referrals.tsx
│   │   │   ├── ActiveInterns.tsx
│   │   │   ├── Reports.tsx
│   │   │   └── Login.tsx
│   │   ├── services/
│   │   │   └── api.ts
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   └── tsconfig.json
│
├── backend/                        
│   ├── main.py
│   ├── requirements.txt
│   ├── .env
│   └── app/
│       ├── __init__.py
│       ├── api/
│       │   ├── __init__.py
│       │   ├── referrals.py
│       │   ├── interns.py
│       │   ├── emails.py
│       │   └── chatbot.py
│       ├── ai/
│       │   ├── __init__.py
│       │   ├── resume_parser.py
│       │   ├── email_drafter.py
│       │   └── rag_chatbot.py
│       └── db/
│           ├── __init__.py
│           ├── models.py
│           └── session.py
│
├── docs/                            
│   ├── internship_policy.pdf
│   ├── code_of_conduct.pdf
│   ├── nda_template.pdf
│   └── acceptable_usage.pdf
│
└── README.md


//test creds
id - 1
name - senthil
email - test@gmail.com
password - test12345
role - referrer


to run :

```cd backend```
```python -m venv .venv```
```venv\Scripts\activate```
```pip install -r requirements.txt```


in rag_chatbot.py :
modify line no 12 : DOCS_DIR = path("your_path") 


```uvicorn main:app --reload```

run the create index route before asking question, replace you LLM_key, secret key(hash, import from secrets and get one).

