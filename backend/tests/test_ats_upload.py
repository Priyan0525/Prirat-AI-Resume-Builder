import asyncio
import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient


_TEST_DIRECTORY = tempfile.TemporaryDirectory(prefix="prirat-ats-tests-")
_TEST_PATH = Path(_TEST_DIRECTORY.name)
os.environ.update({
    "AUTH_SECRET_KEY": "test-only-ats-secret-that-is-never-used-outside-tests",
    "AUTH_DATABASE_PATH": str(_TEST_PATH / "users.db"),
    "INTERVIEW_DB": str(_TEST_PATH / "interview.db"),
    "FRONTEND_ORIGINS": "https://frontend.example.test",
    "COOKIE_SECURE": "false",
    "COOKIE_SAMESITE": "lax",
})

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import gemini_service  # noqa: E402
import main  # noqa: E402


class ATSUploadTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)

    def tearDown(self):
        self.client.close()

    def upload(self, contents=b"%PDF-1.7 test"):
        return self.client.post(
            "/upload-resume",
            files={"file": ("resume.pdf", contents, "application/pdf")},
            data={"job_description": "Build reliable services."},
        )

    def test_upload_accepts_matching_multipart_fields_and_returns_analysis(self):
        analysis = {
            "ats_score": 78,
            "matched_keywords": ["Python"],
            "missing_keywords": ["PostgreSQL"],
        }
        ai_analysis = {
            "strengths": ["Built APIs"],
            "skill_gaps": [{"skill": "PostgreSQL", "reason": "Not mentioned."}],
            "improvement_plan": ["Add relevant database experience if accurate."],
        }
        with (
            patch("main.extract_text_from_pdf", return_value="Readable resume text."),
            patch("main.analyze_resume", return_value=analysis),
            patch("main.analyze_resume_with_gemini", return_value=ai_analysis),
        ):
            response = self.upload()

        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result["analysis"]["ats_score"], 78)
        self.assertEqual(result["analysis"]["matched_keywords"], ["Python"])
        self.assertEqual(result["analysis"]["missing_keywords"], ["PostgreSQL"])
        self.assertEqual(result["analysis"]["ai_analysis"], ai_analysis)
        self.assertEqual(result["analysis"]["ai_status"], "success")

    def test_invalid_pdf_returns_validation_error(self):
        response = self.upload(b"not a PDF")

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "The uploaded file is not a valid PDF.")

    def test_gemini_timeout_returns_rule_based_results_without_hanging(self):
        def delayed_gemini(*_args):
            time.sleep(0.05)
            return {"strengths": ["Should not be used"]}

        with (
            patch("main.extract_text_from_pdf", return_value="Readable resume text."),
            patch("main.analyze_resume", return_value={"ats_score": 63}),
            patch("main.analyze_resume_with_gemini", side_effect=delayed_gemini),
            patch.object(main, "AI_ANALYSIS_TIMEOUT_SECONDS", 0.005),
        ):
            response = self.upload()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["analysis"]["ats_score"], 63)
        self.assertIsNone(response.json()["analysis"]["ai_analysis"])
        self.assertEqual(response.json()["analysis"]["ai_status"], "unavailable")

    def test_gemini_client_uses_a_bounded_http_timeout(self):
        client = SimpleNamespace(
            models=SimpleNamespace(
                generate_content=Mock(
                    return_value=SimpleNamespace(
                        text=json.dumps({
                            "match_summary": "Summary",
                            "strengths": [],
                            "skill_gaps": [],
                            "keyword_recommendations": [],
                            "rewrite_suggestions": [],
                            "improvement_plan": [],
                            "interview_talking_points": [],
                        })
                    )
                )
            )
        )
        with (
            patch.object(gemini_service, "GEMINI_API_KEY", "test-only-key"),
            patch.object(gemini_service.genai, "Client", return_value=client) as create_client,
        ):
            result = gemini_service.analyze_resume_with_gemini(
                "Resume text",
                "Job description",
            )

        self.assertIn("match_summary", result)
        http_options = create_client.call_args.kwargs["http_options"]
        self.assertEqual(
            http_options.timeout,
            gemini_service.GEMINI_HTTP_TIMEOUT_MS,
        )


if __name__ == "__main__":
    unittest.main()
