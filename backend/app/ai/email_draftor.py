"""
email_draftor.py
─────────────────
Drafts outgoing emails for Intern Flow events.

Strategy:
  • For known email types, we use your actual Hexaware template text —
    Python fills the {placeholders} directly.  No AI call needed.
  • For custom / one-off types, we fall back to Groq AI drafting.

Context keys used by templates:
    intern_name, intern_email, candidate_phone, candidate_college,
    candidate_degree, mentor_name, mentor_email, referrer_name,
    department, project_title, start_date, end_date, duration_months,
    non_worker_id, ad_account_id, extension_end_date, company_name,
    hr_contact_name, hr_contact_email, hr_contact_phone
"""

import os
import json
from groq import Groq
from dotenv import load_dotenv

load_dotenv()
client = Groq(api_key=os.getenv("GROQ_API_KEY"))

# ── Safe placeholder replacement ─────────────────────────
class _SafeDict(dict):
    """Returns <Key Name> for any missing placeholder key."""
    def __missing__(self, key):
        return f"<{key.replace('_', ' ').title()}>"


# ── Email purpose descriptions (for AI fallback) ──────────
EMAIL_PURPOSES = {
    # ── Standard templates (real Hexaware text) ───────────
    "referral_form_request":    "Request to referrer to fill out and sign the internship referral form",
    "nda_and_joining_form":     "Onboarding email to candidate: congratulations, NDA signing instructions, mentor details, joining form",
    "id_creation_alert":        "Request to HR team to create a Non-Worker employee ID for the internship candidate",
    "nda_docusign":             "Notification to candidate that the NDA document will be shared via DocuSign for signature",
    "start_confirmation":       "Documentation complete — email to candidate, mentor and referrer that the internship can now begin",
    "delay_notification":       "Update to mentor and referrer about a delay in the documentation process",
    "site_access_alert":        "Request to Admin/Security team to allow campus access and provide temporary ID card for intern",
    "congratulations":          "Official internship confirmation / offer letter email to the candidate with all key details",
    "ad_credentials":           "Delivery of Hexaware email ID and login credentials to the intern",
    "mentor_contact_update":    "Email to mentor with the intern's new Hexaware email address and updated contact details",
    "intern_connect_mentor":    "Email to intern asking them to contact their assigned mentor to begin the internship",
    "mentor_connect_intern":    "Email to mentor asking them to connect with the intern to begin the internship",
    "closure_reminder":         "Email to mentor about upcoming internship end date, ID revocation, and extension option",
    "ad_deactivation_request":  "Request to HR to deactivate the intern's Non-Worker ID and system access after the last working day",
    "certificate_application":  "Email to intern asking them to fill and submit the completion certificate application form",
    "certificate_ready":        "Congratulations email to intern with their internship completion certificate",
    # ── Additional / legacy types ─────────────────────────
    "nda_reminder":             "Urgent reminder to candidate to sign NDA before internship start",
    "nda_reminder_hr":          "Copy to HR that NDA reminder was sent — escalation notice",
    "joining_form_reminder":    "Reminder to intern to submit their joining form as it is still pending",
    "id_reminder":              "Reminder to HR to create Non-Worker ID for intern — SLA escalation",
    "ad_reminder":              "Reminder to IT team to provision Active Directory account for intern",
    "access_reminder":          "Reminder to Security team to grant badge/site access for intern",
    "nda_signed_confirmation":  "Confirmation that the intern's NDA has been signed and recorded",
    "id_created_intern":        "Notification to intern with their newly issued Non-Worker ID",
    "rejection":                "Polite rejection email to candidate whose referral was not approved",
    "extension_notification":   "Notification that the internship has been extended with a new end date",
    "mutual_connect":           "Prompt to intern and mentor to connect on Microsoft Teams",
    "referral_received":        "Notification to HR team that a new internship referral has been submitted",
}


# ── Real Hexaware email templates ─────────────────────────
# Placeholders use Python {key} syntax.
# _SafeDict fills any missing key with <Key Name>.

_TEMPLATE_LIBRARY: dict[str, dict[str, str]] = {

    "referral_form_request": {
        "subject": "Internship Referral Form – Action Required",
        "body": """\
Hi {referrer_name},

We kindly request you to fill out the attached form and share it with us to proceed with the next steps.

  • The candidate can update the basic details
  • Other details can be filled by you

Please sign the document and share it with us so we can initiate the internship process.

(Please attach the referral form while responding to this email.)

Best regards,
HR Team | {company_name}""",
    },

    "nda_and_joining_form": {
        "subject": "Internship Onboarding – NDA & Joining Form Required",
        "body": """\
Dear {intern_name},

Congratulations on being selected for the Internship at {company_name}!

As part of the internship onboarding process, we require you to sign the Non-Disclosure Agreement (NDA). Please find the attached document, fill it out, add your digital signature at the end, convert it to PDF format, and share the signed PDF document with us.

Kindly ensure that this activity is completed before {deadline}.

Additionally, here are the details of your mentor:

  Mentor Name:    {mentor_name}
  Email Address:  {mentor_email}

Should you have any questions or need assistance, feel free to reach out.

(Please also attach the completed joining form document while responding.)

Best regards,
HR Team | {company_name}""",
    },

    "id_creation_alert": {
        "subject": "Non-Worker ID Creation Request – {intern_name}",
        "body": """\
Dear Prasanna,

Internship trainee "{intern_name}" is selected to do internship in {company_name} from {start_date}.

Please create a Non-Worker Employee ID for the internship participant "{intern_name}" to create the generic email ID.

Please find the attached joining form document of the participant.

Also, please find below the other details:

  Line Manager:       {mentor_name}
  Department:         {department}
  Joining Location:   {joining_location}
  Project End Date:   {end_date}

(Please attach the joining form document shared by the candidate while forwarding.)

Best regards,
HR Team | {company_name}""",
    },

    "nda_docusign": {
        "subject": "NDA Document for Signature – Action Required",
        "body": """\
Dear {intern_name},

As part of our onboarding process, we kindly request you to review and sign the Non-Disclosure Agreement (NDA) document.

The HR team will be sharing the document with you shortly via DocuSign. Please keep an eye on your inbox for an email from DocuSign and follow the instructions to complete the signing process at your earliest convenience.

If you have any questions or face any issues accessing the document, feel free to reach out to us:

  Name:   {hr_contact_name}
  Email:  {hr_contact_email}
  Phone:  {hr_contact_phone}

Thank you for your prompt attention to this matter.

Best regards,
HR Team | {company_name}""",
    },

    "start_confirmation": {
        "subject": "Internship Documentation Completed – Ready to Begin!",
        "body": """\
Dear {intern_name}, {mentor_name}, and {referrer_name},

I'm happy to inform you that the documentation process for {intern_name} has been successfully completed.

We are now all set to begin the internship as per the planned schedule. Thank you for your support and cooperation throughout the onboarding process.

Looking forward to a great start and a productive internship journey ahead!

If you have any questions or need further assistance, please feel free to reach out.

Best regards,
HR Team | {company_name}""",
    },

    "delay_notification": {
        "subject": "Update on Internship Documentation Process",
        "body": """\
Dear {mentor_name} and {referrer_name},

I hope this message finds you well.

I would like to inform you that there has been a slight delay in completing the documentation process for {intern_name}'s internship. We are actively working with the candidate to resolve the pending formalities and expect to close this shortly.

We appreciate your patience and support, and we will keep you updated once the process is completed and we're ready to begin as per the plan.

Please feel free to reach out if you have any questions or need further clarification.

Best regards,
HR Team | {company_name}""",
    },

    "site_access_alert": {
        "subject": "Internship Participant Campus Access – {intern_name}",
        "body": """\
Hi team,

Internship participant "{intern_name}" will be coming to the {company_name} office from {start_date} till {end_date} for their internship. Please allow them inside the campus.

Note: They will be bringing their personal laptop for internship work activities.

---

Dear Vaithee,

Following participant will be coming to the Chennai office from {start_date} till {end_date} for the Internship Program.

  Candidate Name:  {intern_name}

Kindly provide a temporary ID card and access card for them.

Best regards,
HR Team | {company_name}""",
    },

    "congratulations": {
        "subject": "Internship Confirmation – Welcome Aboard, {intern_name}!",
        "body": """\
Dear {intern_name},

We are delighted to officially confirm your internship position with our organisation.

  Name:                    {intern_name}
  Degree:                  {candidate_degree}
  College Name:            {candidate_college}
  Mobile No:               {candidate_phone}
  Project Title:           {project_title}
  Project Duration:        {duration_months} months
  Start Date:              {start_date}
  End Date:                {end_date}
  In-Person / Hybrid:      Office – On-site
  Project Guide / Mentor:  {mentor_name}
  Mentor Email:            {mentor_email}
  Location:                Chennai

Please consider this email as proof for your college.

We eagerly anticipate your arrival and look forward to welcoming you on board.

Kindly remember to bring your personal laptop to the office to fulfil your internship responsibilities.

Once your Non-Worker ID is created, you will be able to connect to the {company_name} network using the "Hex-Byod" Wi-Fi.

Don't hesitate to reach out to your mentor for guidance on your internship tasks and to schedule your work-from-office days.

Looking forward to a productive and successful internship together!

Best regards,
HR Team | {company_name}""",
    },

    "ad_credentials": {
        "subject": "Generic Mail ID for Working with Projects and Assignments",
        "body": """\
Dear {intern_name},

Please find the below email ID details for your internship with {company_name}.

  OWA URL:         https://outlook.office365.com
  Employee ID:     {non_worker_id}
  Name:            {intern_name}
  Hexaware Email:  {ad_account_id}

For password reset, please enroll at https://art.hexaware.com/ or reach out to the Global Service Desk:
  Phone: 18001024392
  Email: GSD@hexaware.com

Best regards,
HR Team | {company_name}""",
    },

    "mentor_contact_update": {
        "subject": "Internship Candidate Hexaware Email ID – {intern_name}",
        "body": """\
Dear {mentor_name},

I hope this email finds you well.

I wanted to inform you that going forward, we will be using the below internship candidate's {company_name} email ID for all communication regarding the internship.

Please update your records accordingly and use the following email address for any correspondence:

  S.No  Name          Hexaware Email    College        Phone No  Start Date   End Date
  1     {intern_name} {ad_account_id}   {candidate_college}  {candidate_phone}  {start_date}  {end_date}

If you have any questions or need further information, feel free to reach out to me.

Thank you for your attention to this matter.

Best regards,
HR Team | {company_name}""",
    },

    "intern_connect_mentor": {
        "subject": "Connect with Your Mentor to Begin Your Internship",
        "body": """\
Dear {intern_name},

Hope you're doing well.

We're glad to inform you that all formalities have been completed, and you're now ready to begin your internship.

Kindly contact your assigned mentor, {mentor_name}, to initiate the onboarding and start your internship journey. Please coordinate with them regarding your start date, initial tasks, and any other guidance you may need.

Wishing you a great start and a successful internship experience!

If you need any assistance, feel free to reach out.

Best regards,
HR Team | {company_name}""",
    },

    "mentor_connect_intern": {
        "subject": "Request to Connect with Intern to Begin Internship",
        "body": """\
Dear {mentor_name},

Hope you're doing well.

I'm pleased to inform you that the documentation process for {intern_name} has been successfully completed. We're now ready to begin the internship as per the planned schedule.

Kindly connect with the candidate to initiate the onboarding and guide them through the initial steps of the internship. Please let us know if you need any support from our side.

Thank you for your continued support and mentorship.

Best regards,
HR Team | {company_name}""",
    },

    "closure_reminder": {
        "subject": "Internship Closure and ID Revocation – Action Required",
        "body": """\
Dear {mentor_name},

Hope you're doing well.

This is to inform you that {intern_name}'s internship is scheduled to end on {end_date}. As part of the closure process, the intern's system access and ID will be revoked accordingly.

If you require an extension for the internship, please let us know before {extension_deadline}. In case we do not receive a response by then, we will proceed with revoking the ID and consider that no extension is required.

Thank you for your support throughout the internship period. Please feel free to reach out if you have any questions or need assistance.

Best regards,
HR Team | {company_name}""",
    },

    "ad_deactivation_request": {
        "subject": "Request to Deactivate Internship Candidate ID – {intern_name}",
        "body": """\
Hi Minjal,

Request your support to deactivate the internship candidate ID below.

Please mark {end_date} as the Last Working Day on priority.

  Employee ID:  {non_worker_id}
  Name:         {intern_name}
  Email ID:     {ad_account_id}

Best regards,
HR Team | {company_name}""",
    },

    "certificate_application": {
        "subject": "Internship Completion – Certificate Application Form",
        "body": """\
Hi {intern_name},

Please find the attached application form to be filled in regarding your internship programme.

Kindly fill in the form and share it with us as early as possible.

You will receive the Project Completion Certificate to your personal email address once you share the completed form with us.

(Please attach the completion certificate application form while responding.)

Best regards,
HR Team | {company_name}""",
    },

    "certificate_ready": {
        "subject": "Internship Completion Certificate – Congratulations, {intern_name}!",
        "body": """\
Dear {intern_name},

Heartfelt congratulations on the successful completion of your internship with us! It has been a pleasure witnessing your commitment, enthusiasm, and valuable contributions throughout this journey.

We are delighted to share your Internship Completion Certificate, attached to this email, as a testament to your hard work and dedication.

This milestone is worth celebrating! We encourage you to showcase your achievement by posting the certificate on LinkedIn.

Wishing you all the very best in your future endeavours!

Best regards,
{mentor_name} & HR Team | {company_name}""",
    },

    # ── Additional types ──────────────────────────────────

    "nda_signed_confirmation": {
        "subject": "NDA Signed Successfully – {intern_name}",
        "body": """\
Dear {intern_name},

Thank you for signing the Non-Disclosure Agreement. We have successfully received and recorded your signed NDA.

You are now one step closer to starting your internship. We will reach out shortly with the next steps.

Best regards,
HR Team | {company_name}""",
    },

    "id_created_intern": {
        "subject": "Your Non-Worker ID Has Been Created – {intern_name}",
        "body": """\
Dear {intern_name},

We're pleased to inform you that your Non-Worker Employee ID has been successfully created.

  Non-Worker ID:  {non_worker_id}

You will need this ID for site access and to set up your network credentials. Please keep it safe.

We will send your login credentials separately once your Active Directory account is provisioned.

Best regards,
HR Team | {company_name}""",
    },

    "rejection": {
        "subject": "Internship Application Update – {intern_name}",
        "body": """\
Dear {intern_name},

Thank you for your interest in the internship programme at {company_name}.

After careful consideration, we regret to inform you that we are unable to proceed with your application at this time. We appreciate the time and effort you invested in the process.

We encourage you to keep developing your skills and wish you all the best in your future endeavours.

Best regards,
HR Team | {company_name}""",
    },

    "referral_received": {
        "subject": "New Internship Referral Submitted – {intern_name}",
        "body": """\
Dear HR Team,

A new internship referral has been submitted and is pending your review.

  Candidate Name:  {intern_name}
  Email:           {intern_email}
  Department:      {department}
  Project:         {project_title}
  Mentor:          {mentor_name}
  Start Date:      {start_date}
  End Date:        {end_date}

Please log in to the Hexaware Internship platform to review and approve or reject this referral.

Best regards,
Hexaware Internship Platform | {company_name}""",
    },

    # ── Escalation / Reminder templates ──────────────────────────────────

    "nda_reminder": {
        "subject": "ACTION REQUIRED: Please Sign Your NDA – {company_name} Internship",
        "body": """\
Dear {intern_name},

This is a friendly reminder that your Non-Disclosure Agreement (NDA) for the internship at {company_name} is still pending your signature.

Your internship cannot proceed until the NDA is signed. Please complete this step at the earliest.

  Internship Details
  ──────────────────
  Department : {department}
  Project    : {project_title}
  Mentor     : {mentor_name}
  Start Date : {start_date}
  End Date   : {end_date}

To sign the NDA, please log in to the Hexaware Internship Portal and navigate to the Document Signing section.

If you face any issues, please contact HR immediately.

Best regards,
{company_name} HR Team""",
    },

    "nda_reminder_hr": {
        "subject": "NDA Pending: {intern_name} – Escalation Alert",
        "body": """\
Dear HR Team,

This is an automated escalation alert. The following intern has not yet signed their NDA:

  Intern Name  : {intern_name}
  Intern Email : {intern_email}
  Department   : {department}
  Start Date   : {start_date}
  Mentor       : {mentor_name}

A reminder email has been sent to the intern. Please follow up if the NDA is not signed within 24 hours.

Best regards,
{company_name} Internship Platform""",
    },

    "joining_form_reminder": {
        "subject": "ACTION REQUIRED: Submit Your Joining Form – {company_name} Internship",
        "body": """\
Dear {intern_name},

We noticed that your joining form for the {company_name} internship has not been submitted yet.

Please complete and submit your joining form at your earliest convenience. This is required before we can proceed with your onboarding.

  Department : {department}
  Project    : {project_title}
  Mentor     : {mentor_name}
  Start Date : {start_date}

Please log in to the Hexaware Internship Portal to fill and submit the joining form.

Best regards,
{company_name} HR Team""",
    },

    "id_reminder": {
        "subject": "ACTION REQUIRED: Create Non-Worker ID for {intern_name}",
        "body": """\
Dear HR Team,

This is an escalation reminder. The Non-Worker ID for the following intern is still pending creation (SLA: 1 business day):

  Intern Name  : {intern_name}
  Intern Email : {intern_email}
  Department   : {department}
  Project      : {project_title}
  Start Date   : {start_date}

Please create the Non-Worker ID and update the system as soon as possible.

This action is blocking the intern's onboarding progress.

Best regards,
{company_name} Internship Platform""",
    },

    "ad_reminder": {
        "subject": "ACTION REQUIRED: Provision AD Account for {intern_name}",
        "body": """\
Dear IT Team,

This is an escalation reminder. The Active Directory (AD) account provisioning for the following intern is still pending:

  Intern Name    : {intern_name}
  Non-Worker ID  : {non_worker_id}
  Department     : {department}
  Project        : {project_title}
  Start Date     : {start_date}

Please provision the AD account and shared credentials at the earliest. This is blocking the intern from accessing required systems.

Best regards,
{company_name} Internship Platform""",
    },

    "access_reminder": {
        "subject": "ACTION REQUIRED: Grant Site Access for {intern_name}",
        "body": """\
Dear Security / Admin Team,

This is a reminder that site access (badge and building access) for the following intern is still pending:

  Intern Name    : {intern_name}
  Non-Worker ID  : {non_worker_id}
  Department     : {department}
  Start Date     : {start_date}

Please process the site access request at the earliest so the intern can report to work.

Best regards,
{company_name} Internship Platform""",
    },
}


# ── Core function ─────────────────────────────────────────

def draft_email(email_type: str, context: dict) -> dict:
    """
    Return {"subject": ..., "to": ..., "body": ...} for the given email type.

    Uses real Hexaware templates when available (fills {placeholders} with
    context values).  Falls back to Groq AI for unknown / custom types.
    """
    ctx = _SafeDict({
        "company_name": "Hexaware",
        **{k: (str(v) if v is not None else "") for k, v in context.items()},
    })

    if email_type in _TEMPLATE_LIBRARY:
        tmpl    = _TEMPLATE_LIBRARY[email_type]
        subject = tmpl["subject"].format_map(ctx)
        body    = tmpl["body"].format_map(ctx)

        # Infer "to" from recipient_role in context
        role = context.get("recipient_role", "")
        if role == "mentor":
            to = context.get("mentor_email", "")
        elif role == "hr":
            to = "hr@internflow.com"
        elif role == "referrer":
            to = context.get("referrer_email", "")
        elif role == "security":
            to = context.get("security_email", "prakash@internflow.com")
        else:
            to = context.get("intern_email", "")

        # Override "to" with explicit to_email if provided
        if context.get("to_email"):
            to = context["to_email"]

        return {"subject": subject, "to": to, "body": body}

    # ── AI fallback for unlisted types ───────────────────
    return _ai_draft(email_type, context)


def _ai_draft(email_type: str, context: dict) -> dict:
    purpose      = EMAIL_PURPOSES.get(email_type, "professional HR communication for internship programme")
    context_lines = "\n".join(f"  - {k}: {v}" for k, v in context.items() if v)

    prompt = f"""You are a professional HR communication specialist for the "Intern Flow" internship management platform.

Draft an email for the following purpose:
{purpose}

Available context:
{context_lines}

Guidelines:
- Warm, professional, and clear tone
- Address the recipient by name if available
- Include all relevant context details naturally
- Concise but complete — no filler paragraphs
- Close with: "Best regards,\\nHR Team | Intern Flow Platform"
- If any context value is unknown, omit that detail gracefully

Return ONLY a valid JSON object — no markdown, no explanation:
{{
  "subject": "clear email subject line",
  "to": "recipient email address if available, otherwise empty string",
  "body": "complete email body, use \\n for line breaks"
}}"""

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {"role": "system", "content": "You are a precise professional email writer. Return valid JSON only."},
            {"role": "user",   "content": prompt},
        ],
        temperature=0.4,
        max_tokens=900,
    )

    raw = response.choices[0].message.content.strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        clean = raw.replace("```json", "").replace("```", "").strip()
        return json.loads(clean)
