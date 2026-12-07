
import json
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError


GREENHOUSE_BOARDS = {
    "stripe": "Stripe",
    "gitlab": "GitLab",
    "okta": "Okta",
    "newrelic": "New Relic"
}


def fetch_company_jobs(board_token, company_name):
    url = (
        f"https://boards-api.greenhouse.io/v1/boards/"
        f"{board_token}/jobs?content=true"
    )

    request = Request(
        url,
        headers={"User-Agent": "AI-ATS-Resume-Builder/1.0"}
    )

    try:
        with urlopen(request, timeout=20) as response:
            data = json.loads(response.read().decode("utf-8"))

    except HTTPError as error:
        if error.code == 404:
            return []
        raise RuntimeError(f"{company_name}: HTTP {error.code}")

    except URLError:
        raise RuntimeError(f"Unable to connect to {company_name}")

    india_jobs = []

    for job in data.get("jobs", []):
        location = job.get("location", {}).get("name", "")

        if "india" not in location.lower():
            continue

        india_jobs.append({
            "id": job.get("id"),
            "company": company_name,
            "title": job.get("title"),
            "location": location,
            "posted_at": job.get("first_published"),
            "description": job.get("content", ""),
            "application_url": job.get("absolute_url"),
            "source": "Greenhouse"
        })

    return india_jobs


def fetch_all_india_jobs():
    all_jobs = []
    errors = []

    for token, company in GREENHOUSE_BOARDS.items():
        try:
            company_jobs = fetch_company_jobs(token, company)
            all_jobs.extend(company_jobs)

        except RuntimeError as error:
            errors.append(str(error))

    return {
        "success": True,
        "country": "India",
        "total_jobs": len(all_jobs),
        "companies_checked": len(GREENHOUSE_BOARDS),
        "jobs": all_jobs,
        "source_errors": errors
    }
