import json
import os
import re
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types


# Load API key securely from backend/.env
load_dotenv(Path(__file__).resolve().parent / ".env")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

MODEL_NAME = "gemini-3.8-flash"
GEMINI_HTTP_TIMEOUT_MS = 30_000


def analyze_resume_with_gemini(
    resume_text: str,
    job_description: str
) -> dict:

    if not GEMINI_API_KEY:
        raise RuntimeError(
            "Gemini API key is missing. Check backend/.env"
        )

    if not resume_text.strip():
        raise ValueError("Resume text cannot be empty.")

    if not job_description.strip():
        raise ValueError("Job description cannot be empty.")

    client = genai.Client(
        api_key=GEMINI_API_KEY,
        http_options=types.HttpOptions(timeout=GEMINI_HTTP_TIMEOUT_MS)
    )

    prompt = f"""
You are an expert technical recruiter and resume improvement assistant.

Analyze the candidate's resume against the supplied job description.

IMPORTANT RULES:
1. Never invent experience, qualifications, projects, skills or achievements.
2. Only recommend changes supported by the candidate's actual information.
3. Clearly distinguish existing strengths from missing requirements.
4. Do not guarantee interviews, selection or ATS scores.
5. Give practical, specific and professional recommendations.
6. Do not treat a missing keyword as proof that the candidate lacks that skill.

RESUME:
{resume_text[:18000]}

JOB DESCRIPTION:
{job_description[:10000]}

Return ONLY valid JSON using this exact structure:

{{
    "match_summary": "A concise explanation of the candidate's fit",
    "strengths": [
        "Existing strength supported by the resume"
    ],
    "skill_gaps": [
        {{
            "skill": "Skill name",
            "importance": "High, Medium or Low",
            "reason": "Why it matters for this role"
        }}
    ],
    "keyword_recommendations": [
        "Relevant keyword to consider if genuinely applicable"
    ],
    "rewrite_suggestions": [
        {{
            "section": "Resume section",
            "original_issue": "What needs improvement",
            "suggested_version": "Improved wording based only on supplied facts"
        }}
    ],
    "improvement_plan": [
        "Specific action the candidate can take"
    ],
    "interview_talking_points": [
        "A topic the candidate can explain using their real experience"
    ]
}}
"""

    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.2,
            response_mime_type="application/json",
            max_output_tokens=3000
        )
    )

    if not response.text:
        raise RuntimeError("Gemini returned an empty response.")

    try:
        result = json.loads(response.text)
    except json.JSONDecodeError:
        cleaned = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            response.text.strip(),
            flags=re.IGNORECASE
        )
        result = json.loads(cleaned)

    required_fields = [
        "match_summary",
        "strengths",
        "skill_gaps",
        "keyword_recommendations",
        "rewrite_suggestions",
        "improvement_plan",
        "interview_talking_points"
    ]

    for field in required_fields:
        if field not in result:
            raise RuntimeError(
                f"Gemini response is missing the field: {field}"
            )

    return result