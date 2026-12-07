import asyncio
import fastapi
import os
import uuid

from fastapi.middleware.cors import CORSMiddleware

# --------------------------------------------------
# IMPORT EXISTING BACKEND MODULES
# --------------------------------------------------

if __package__:
    from .ats_analyzer import analyze_resume
    from .gemini_service import analyze_resume_with_gemini
    from .jobs import fetch_all_india_jobs
    from .resume_parser import extract_text_from_pdf
    from .interview_router import router as interview_router
    from .auth import router as auth_router

else:
    from ats_analyzer import analyze_resume
    from gemini_service import analyze_resume_with_gemini
    from jobs import fetch_all_india_jobs
    from resume_parser import extract_text_from_pdf
    from interview_router import router as interview_router
    from auth import router as auth_router


# --------------------------------------------------
# CREATE FASTAPI APPLICATION
# --------------------------------------------------

app = fastapi.FastAPI(
    title="AI ATS Resume Builder",
    description=(
        "AI-powered career platform with "
        "Resume Analysis, Job Matching, "
        "Interview Studio and Secure Authentication"
    ),
    version="1.5.0"
)


# --------------------------------------------------
# REGISTER API ROUTERS
# --------------------------------------------------

app.include_router(auth_router)
app.include_router(interview_router)

AI_ANALYSIS_TIMEOUT_SECONDS = 35
MAX_RESUME_BYTES = 10 * 1024 * 1024


# --------------------------------------------------
# CORS CONFIGURATION
# --------------------------------------------------

cors_origins = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
}
cors_origins.update(
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGINS", "").split(",")
    if origin.strip()
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# HOME ROUTE
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "Welcome to AI ATS Resume Builder!",
        "status": "Backend is running successfully",
        "version": "1.5.0",
        "features": [
            "User Registration",
            "Secure Login",
            "JWT Authentication",
            "Refresh Token Rotation",
            "Password Management",
            "Resume ATS Analysis",
            "Gemini AI Analysis",
            "Live Job Matching",
            "Interview Studio"
        ]
    }


# --------------------------------------------------
# HEALTH CHECK
# --------------------------------------------------

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "application": "AI ATS Resume Builder",
        "version": "1.5.0"
    }


# --------------------------------------------------
# RESUME UPLOAD AND ATS ANALYSIS
# --------------------------------------------------

@app.post("/upload-resume")
async def upload_resume(
    file: fastapi.UploadFile = fastapi.File(...),
    job_description: str = fastapi.Form(default="")
):

    # Validate filename
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise fastapi.HTTPException(
            status_code=400,
            detail="Only PDF resumes are supported."
        )

    # Read uploaded file
    contents = await file.read(MAX_RESUME_BYTES + 1)

    # Validate PDF signature
    if not contents.startswith(b"%PDF"):
        raise fastapi.HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid PDF."
        )

    # Validate file size (10 MB)
    if len(contents) > MAX_RESUME_BYTES:
        raise fastapi.HTTPException(
            status_code=413,
            detail="Resume file must be smaller than 10 MB."
        )

    # Validate job description
    if not job_description.strip():
        raise fastapi.HTTPException(
            status_code=400,
            detail="Please provide a job description."
        )

    os.makedirs("uploads", exist_ok=True)

    safe_filename = f"{uuid.uuid4().hex}.pdf"
    file_path = os.path.join("uploads", safe_filename)

    try:
        # Save uploaded PDF temporarily
        with open(file_path, "wb") as f:
            f.write(contents)

        # Extract resume text
        extracted_text = await asyncio.to_thread(
            extract_text_from_pdf,
            file_path
        )

        if not extracted_text.strip():
            raise fastapi.HTTPException(
                status_code=400,
                detail="No readable text found in this PDF."
            )

        # Rule-based ATS analysis
        analysis = await asyncio.to_thread(
            analyze_resume,
            extracted_text,
            job_description
        )

        # Gemini AI analysis
        try:
            ai_analysis = await asyncio.wait_for(
                asyncio.to_thread(
                    analyze_resume_with_gemini,
                    extracted_text,
                    job_description
                ),
                timeout=AI_ANALYSIS_TIMEOUT_SECONDS
            )

            analysis["ai_analysis"] = ai_analysis
            analysis["ai_status"] = "success"

        except asyncio.TimeoutError:
            analysis["ai_analysis"] = None
            analysis["ai_status"] = "unavailable"
        except Exception as error:
            print(f"Gemini analysis unavailable: {error}")

            analysis["ai_analysis"] = None
            analysis["ai_status"] = "unavailable"

        return {
            "success": True,
            "filename": file.filename,
            "extracted_text": extracted_text,
            "analysis": analysis
        }

    finally:
        # Delete temporary uploaded file
        if os.path.exists(file_path):
            os.remove(file_path)


# --------------------------------------------------
# LIVE JOB MATCHING
# --------------------------------------------------

@app.get("/jobs")
def get_jobs():

    try:
        return fetch_all_india_jobs()

    except RuntimeError as error:
        raise fastapi.HTTPException(
            status_code=502,
            detail=str(error)
        )


# --------------------------------------------------
# APPLICATION STARTUP
# --------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=8000
    )
