import json
import os
import sys
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from fastapi.testclient import TestClient


_TEST_DIRECTORY = tempfile.TemporaryDirectory(prefix="prirat-job-tests-")
_TEST_PATH = Path(_TEST_DIRECTORY.name)
os.environ.update({
    "AUTH_SECRET_KEY": "test-only-job-secret-that-is-never-used-outside-tests",
    "AUTH_DATABASE_PATH": str(_TEST_PATH / "users.db"),
    "INTERVIEW_DB": str(_TEST_PATH / "interview.db"),
    "FRONTEND_ORIGINS": "https://frontend.example.test",
    "COOKIE_SECURE": "false",
    "COOKIE_SAMESITE": "lax",
})

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import jobs  # noqa: E402
import main  # noqa: E402


def feed_response(jobs_list):
    return BytesIO(json.dumps({"jobs": jobs_list}).encode("utf-8"))


def sample_job(location="India"):
    return {
        "id": 101,
        "title": "Test Software Engineer",
        "location": {"name": location},
        "first_published": "2026-01-15T00:00:00Z",
        "content": "Test-only listing content.",
        "absolute_url": "https://jobs.example.test/test-listing",
    }


class JobRetrievalTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)

    def tearDown(self):
        self.client.close()

    def test_successful_feed_filters_locations_and_preserves_job_contract(self):
        payload = feed_response([
            sample_job("India"),
            sample_job("United States"),
        ])
        with patch("jobs.urlopen", return_value=payload) as urlopen:
            found = jobs.fetch_company_jobs("test-board", "Test Company")

        self.assertEqual(len(found), 1)
        self.assertEqual(found[0]["company"], "Test Company")
        self.assertEqual(found[0]["location"], "India")
        self.assertEqual(found[0]["source"], "Greenhouse")
        self.assertEqual(urlopen.call_args.kwargs["timeout"], jobs.FEED_TIMEOUT_SECONDS)

    def test_temporary_network_failure_retries_once_with_timeout(self):
        payload = feed_response([sample_job()])
        with (
            patch("jobs.urlopen", side_effect=[URLError("temporary"), payload]) as urlopen,
            patch("jobs.time.sleep") as sleep,
        ):
            found = jobs.fetch_company_jobs("test-board", "Test Company")

        self.assertEqual(len(found), 1)
        self.assertEqual(urlopen.call_count, 2)
        sleep.assert_called_once_with(jobs.RETRY_BACKOFF_SECONDS)
        self.assertTrue(all(
            call.kwargs["timeout"] == jobs.FEED_TIMEOUT_SECONDS
            for call in urlopen.call_args_list
        ))

    def test_feed_timeout_retries_once_then_reports_a_source_error(self):
        with (
            patch("jobs.urlopen", side_effect=[TimeoutError(), TimeoutError()]) as urlopen,
            patch("jobs.time.sleep"),
        ):
            with self.assertRaisesRegex(RuntimeError, "network error or timeout"):
                jobs.fetch_company_jobs("test-board", "Test Company")

        self.assertEqual(urlopen.call_count, jobs.FEED_MAX_ATTEMPTS)

    def test_rate_limited_feed_retries_respecting_retry_after(self):
        limited = HTTPError(
            "https://jobs.example.test/feed",
            429,
            "Rate limited",
            {"Retry-After": "0"},
            BytesIO(),
        )
        with (
            patch("jobs.urlopen", side_effect=[limited, feed_response([sample_job()])]) as urlopen,
            patch("jobs.time.sleep") as sleep,
        ):
            found = jobs.fetch_company_jobs("test-board", "Test Company")

        self.assertEqual(len(found), 1)
        self.assertEqual(urlopen.call_count, 2)
        sleep.assert_called_once_with(0)

    def test_one_failed_company_does_not_discard_other_company_jobs(self):
        def fetch_one(token, company):
            if token == "unavailable":
                raise RuntimeError(f"{company}: network error or timeout")
            return [{
                "id": 202,
                "company": company,
                "title": "Available role",
                "location": "India",
                "source": "Greenhouse",
            }]

        with (
            patch.object(jobs, "GREENHOUSE_BOARDS", {
                "unavailable": "Unavailable Co",
                "available": "Available Co",
            }),
            patch.object(jobs, "fetch_company_jobs", side_effect=fetch_one),
        ):
            result = jobs.fetch_all_india_jobs()

        self.assertTrue(result["success"])
        self.assertEqual(result["companies_checked"], 2)
        self.assertEqual(len(result["jobs"]), 1)
        self.assertEqual(result["jobs"][0]["company"], "Available Co")
        self.assertEqual(result["source_errors"], ["Unavailable Co: network error or timeout"])

    def test_empty_success_is_distinct_from_failed_feeds(self):
        with (
            patch.object(jobs, "GREENHOUSE_BOARDS", {"empty": "Empty Co"}),
            patch.object(jobs, "fetch_company_jobs", return_value=[]),
        ):
            result = jobs.fetch_all_india_jobs()

        self.assertTrue(result["success"])
        self.assertEqual(result["total_jobs"], 0)
        self.assertEqual(result["jobs"], [])
        self.assertEqual(result["source_errors"], [])

    def test_all_failed_feeds_raise_an_error_instead_of_successful_empty_results(self):
        with (
            patch.object(jobs, "GREENHOUSE_BOARDS", {
                "one": "One Co",
                "two": "Two Co",
            }),
            patch.object(
                jobs,
                "fetch_company_jobs",
                side_effect=RuntimeError("source temporarily unavailable"),
            ),
        ):
            with self.assertRaisesRegex(RuntimeError, "any job source"):
                jobs.fetch_all_india_jobs()

    def test_jobs_endpoint_preserves_success_shape_and_returns_502_when_all_feeds_fail(self):
        api_result = {
            "success": True,
            "country": "India",
            "total_jobs": 0,
            "companies_checked": 1,
            "jobs": [],
            "source_errors": [],
        }
        with patch("main.fetch_all_india_jobs", return_value=api_result):
            success = self.client.get("/jobs")

        self.assertEqual(success.status_code, 200)
        self.assertEqual(success.json(), api_result)

        with patch(
            "main.fetch_all_india_jobs",
            side_effect=RuntimeError("Unable to retrieve listings from any job source."),
        ):
            failure = self.client.get("/jobs")

        self.assertEqual(failure.status_code, 502)
        self.assertIn("any job source", failure.json()["detail"])

    def test_cors_allows_the_configured_production_frontend(self):
        origin = "https://frontend.example.test"
        response = self.client.options("/jobs", headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
        })

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("access-control-allow-origin"), origin)


if __name__ == "__main__":
    unittest.main()
