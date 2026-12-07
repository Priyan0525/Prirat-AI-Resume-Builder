import json
import time
from http.client import HTTPException as HTTPClientException
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


GREENHOUSE_BOARDS = {
    "stripe": "Stripe",
    "gitlab": "GitLab",
    "okta": "Okta",
    "newrelic": "New Relic"
}

FEED_TIMEOUT_SECONDS = 8
FEED_MAX_ATTEMPTS = 2
RETRY_BACKOFF_SECONDS = 0.5
MAX_RETRY_AFTER_SECONDS = 3


def retry_after_seconds(error):
    value = error.headers.get("Retry-After") if error.headers else None
    if not value:
        return None

    try:
        return max(0, float(value))
    except ValueError:
        try:
            retry_at = parsedate_to_datetime(value)
        except (TypeError, ValueError, OverflowError):
            return None

        if retry_at.tzinfo is None:
            retry_at = retry_at.replace(tzinfo=timezone.utc)
        return max(0, (retry_at - datetime.now(timezone.utc)).total_seconds())


def fetch_feed_data(request, company_name):
    for attempt in range(FEED_MAX_ATTEMPTS):
        try:
            with urlopen(request, timeout=FEED_TIMEOUT_SECONDS) as response:
                data = json.loads(response.read().decode("utf-8"))

            if not isinstance(data, dict) or not isinstance(data.get("jobs"), list):
                raise ValueError("Invalid job feed response.")
            if any(not isinstance(job, dict) for job in data["jobs"]):
                raise ValueError("Invalid job feed entry.")
            return data

        except HTTPError as error:
            temporary = error.code in {408, 425, 429} or 500 <= error.code < 600
            if temporary and attempt < FEED_MAX_ATTEMPTS - 1:
                delay = retry_after_seconds(error)
                if delay is None:
                    delay = RETRY_BACKOFF_SECONDS * (2 ** attempt)
                if delay <= MAX_RETRY_AFTER_SECONDS:
                    time.sleep(delay)
                    continue
            raise RuntimeError(f"{company_name}: HTTP {error.code}") from error

        except (
            HTTPClientException,
            URLError,
            OSError,
            UnicodeDecodeError,
            ValueError,
        ) as error:
            if attempt < FEED_MAX_ATTEMPTS - 1:
                time.sleep(RETRY_BACKOFF_SECONDS * (2 ** attempt))
                continue

            reason = "invalid feed response" if isinstance(error, ValueError) else "network error or timeout"
            raise RuntimeError(f"{company_name}: {reason}") from error

    raise RuntimeError(f"{company_name}: feed request failed")


def fetch_company_jobs(board_token, company_name):
    url = f"https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true"
    request = Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "AI-ATS-Resume-Builder/1.0",
        },
    )
    data = fetch_feed_data(request, company_name)
    india_jobs = []

    for job in data["jobs"]:
        location = job.get("location") or {}
        if not isinstance(location, dict):
            raise RuntimeError(f"{company_name}: invalid job location data")

        location_name = location.get("name", "")
        if not isinstance(location_name, str):
            raise RuntimeError(f"{company_name}: invalid job location data")
        if "india" not in location_name.lower():
            continue

        india_jobs.append({
            "id": job.get("id"),
            "company": company_name,
            "title": job.get("title"),
            "location": location_name,
            "posted_at": job.get("first_published"),
            "description": job.get("content", ""),
            "application_url": job.get("absolute_url"),
            "source": "Greenhouse"
        })

    return india_jobs


def fetch_all_india_jobs():
    boards = list(GREENHOUSE_BOARDS.items())
    all_jobs = []
    errors = []

    with ThreadPoolExecutor(max_workers=max(1, len(boards))) as executor:
        futures = [
            (company, executor.submit(fetch_company_jobs, token, company))
            for token, company in boards
        ]

        for company, future in futures:
            try:
                all_jobs.extend(future.result())
            except RuntimeError as error:
                errors.append(str(error))

    if boards and len(errors) == len(boards):
        raise RuntimeError(
            "Unable to retrieve listings from any job source. " + "; ".join(errors)
        )

    return {
        "success": True,
        "country": "India",
        "total_jobs": len(all_jobs),
        "companies_checked": len(boards),
        "jobs": all_jobs,
        "source_errors": errors
    }
