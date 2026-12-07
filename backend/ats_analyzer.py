import re
from collections import Counter


# ---------------------------------------------------------
# SKILL DATABASE
# ---------------------------------------------------------

SKILL_ALIASES = {
    "javascript": ["javascript", "js"],
    "typescript": ["typescript", "ts"],
    "python": ["python", "python3"],
    "java": ["java"],
    "c++": ["c++", "cpp"],
    "c#": ["c#", "c sharp"],
    "golang": ["golang", "go language"],
    "sql": ["sql"],
    "mysql": ["mysql"],
    "postgresql": ["postgresql", "postgres"],
    "mongodb": ["mongodb", "mongo db"],
    "html": ["html", "html5"],
    "css": ["css", "css3"],
    "react": ["react", "react.js"],
    "next.js": ["next.js", "nextjs"],
    "node.js": ["node.js", "nodejs"],
    "express": ["express", "express.js"],
    "fastapi": ["fastapi"],
    "flask": ["flask"],
    "django": ["django"],
    "spring boot": ["spring boot"],
    "rest api": ["rest api", "restful api", "rest apis"],
    "graphql": ["graphql"],
    "docker": ["docker"],
    "kubernetes": ["kubernetes", "k8s"],
    "aws": ["aws", "amazon web services"],
    "azure": ["azure", "microsoft azure"],
    "gcp": ["gcp", "google cloud platform"],
    "git": ["git"],
    "github": ["github"],
    "linux": ["linux"],
    "machine learning": ["machine learning", "ml"],
    "deep learning": ["deep learning"],
    "artificial intelligence": ["artificial intelligence", "ai"],
    "nlp": ["nlp", "natural language processing"],
    "computer vision": ["computer vision"],
    "data analysis": ["data analysis"],
    "data science": ["data science"],
    "pandas": ["pandas"],
    "numpy": ["numpy"],
    "scikit-learn": ["scikit-learn", "sklearn"],
    "tensorflow": ["tensorflow"],
    "pytorch": ["pytorch", "torch"],
    "power bi": ["power bi", "powerbi"],
    "tableau": ["tableau"],
    "excel": ["excel", "microsoft excel"],
    "spark": ["spark", "apache spark"],
    "hadoop": ["hadoop"],
    "jira": ["jira"],
    "figma": ["figma"],
    "selenium": ["selenium"],
    "pytest": ["pytest"],
    "unit testing": ["unit testing"],
    "communication": ["communication"],
    "problem solving": ["problem solving", "problem-solving"],
    "teamwork": ["teamwork", "team work"],
    "leadership": ["leadership"],
    "project management": ["project management"],
    "time management": ["time management"],
    "critical thinking": ["critical thinking"],
    "collaboration": ["collaboration"],
    "adaptability": ["adaptability"],
}

HARD_SKILLS = [
    skill for skill in SKILL_ALIASES
    if skill not in {
        "communication", "problem solving", "teamwork",
        "leadership", "project management", "time management",
        "critical thinking", "collaboration", "adaptability"
    }
]

SOFT_SKILLS = [
    "communication", "problem solving", "teamwork",
    "leadership", "project management", "time management",
    "critical thinking", "collaboration", "adaptability"
]

SKILLS_DATABASE = list(SKILL_ALIASES.keys())

ACTION_VERBS = [
    "built", "developed", "designed", "implemented", "created",
    "led", "managed", "improved", "optimized", "automated",
    "analyzed", "delivered", "launched", "increased", "reduced",
    "collaborated", "architected", "deployed", "migrated",
    "tested", "documented", "mentored", "owned", "executed",
    "integrated", "maintained", "configured", "streamlined",
    "resolved", "generated", "engineered", "validated"
]

STOPWORDS = {
    "the", "and", "for", "with", "you", "your", "our", "are",
    "was", "will", "this", "that", "from", "have", "has", "had",
    "not", "but", "all", "job", "role", "work", "working",
    "ability", "skills", "skill", "experience", "knowledge",
    "candidate", "candidates", "required", "preferred", "using",
    "such", "their", "they", "who", "what", "how", "can",
    "should", "must", "into", "about", "plus", "etc",
    "including", "strong", "good", "great", "team", "years",
    "year", "responsibilities", "requirements", "qualification",
    "qualifications", "looking", "seeking", "opportunity",
    "including", "within", "across", "also", "well", "able",
    "ensure", "support", "various", "new", "related"
}

SENIORITY_PATTERNS = [
    ("intern", r"\b(intern|internship|trainee)\b"),
    ("junior", r"\b(junior|entry[- ]level|fresher|associate)\b"),
    ("mid", r"\b(mid[- ]level|intermediate)\b"),
    ("senior", r"\b(senior|sr\.?|lead|staff|principal)\b"),
]


# ---------------------------------------------------------
# TEXT UTILITIES
# ---------------------------------------------------------

def normalize_text(text):
    text = (text or "").lower()
    text = text.replace("&", " and ")
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def contains_phrase(text, phrase):
    text = normalize_text(text)
    phrase = normalize_text(phrase)

    pattern = (
        r"(?<![a-z0-9])"
        + re.escape(phrase)
        + r"(?![a-z0-9])"
    )
    return bool(re.search(pattern, text))


def extract_email(text):
    return bool(re.search(
        r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
        text or ""
    ))


def extract_phone(text):
    return bool(re.search(
        r"(?<!\w)(?:\+91[\s-]?)?[6-9]\d{9}(?!\w)",
        text or ""
    ))


# ---------------------------------------------------------
# SKILL EXTRACTION
# ---------------------------------------------------------

def find_skills(text, skill_list=None):
    source = skill_list or SKILLS_DATABASE
    found = []
    normalized = normalize_text(text)

    for skill in source:
        aliases = SKILL_ALIASES.get(skill, [skill])

        if any(contains_phrase(normalized, alias) for alias in aliases):
            found.append(skill)

    return found


# ---------------------------------------------------------
# JOB DESCRIPTION ANALYSIS
# ---------------------------------------------------------

def extract_job_title(job_description):
    if not job_description.strip():
        return "Target Role"

    first_line = job_description.strip().splitlines()[0]
    first_line = re.sub(
        r"^(job title|role|position)\s*[:\-]\s*",
        "",
        first_line,
        flags=re.I
    ).strip()

    if 4 <= len(first_line) <= 80:
        return first_line

    match = re.search(
        r"\b(intern|engineer|developer|analyst|scientist|manager|designer|consultant|specialist)\b",
        job_description,
        flags=re.I
    )

    if match:
        start = max(0, match.start() - 24)
        end = min(len(job_description), match.end() + 18)
        snippet = re.sub(
            r"\s+", " ",
            job_description[start:end]
        ).strip(" -:|")
        return snippet[:80]

    return "Target Role"


def detect_seniority(text):
    lowered = normalize_text(text)

    for label, pattern in SENIORITY_PATTERNS:
        if re.search(pattern, lowered):
            return label

    return "unspecified"


def extract_job_keywords(job_description):
    """
    Extract known skill phrases and meaningful terms.
    This is rule-based keyword extraction, not semantic AI.
    """
    if not job_description.strip():
        return []

    found_skills = find_skills(job_description, SKILLS_DATABASE)

    words = re.findall(
        r"\b[a-zA-Z][a-zA-Z0-9+#.-]*\b",
        normalize_text(job_description)
    )

    extra_words = []

    for word in words:
        if (
            len(word) >= 4
            and word not in STOPWORDS
            and word not in found_skills
            and not word.isdigit()
        ):
            extra_words.append(word)

    # Keep frequently repeated meaningful terms.
    frequencies = Counter(extra_words)

    repeated_terms = [
        word for word, count in frequencies.most_common()
        if count >= 2
    ]

    keywords = []
    for item in found_skills + repeated_terms:
        if item not in keywords:
            keywords.append(item)

    return keywords[:40]


# ---------------------------------------------------------
# RESUME CONTENT QUALITY
# ---------------------------------------------------------

def count_action_verbs(text):
    normalized = normalize_text(text)

    return [
        verb for verb in ACTION_VERBS
        if contains_phrase(normalized, verb)
    ]


def count_metrics(text):
    """
    Counts numeric expressions as possible evidence of measurable
    achievements. It does not assume every number is an achievement.
    """
    patterns = [
        r"\b\d+(?:\.\d+)?\s?%",
        r"\b(?:rs\.?|inr|usd|\$|₹)\s?\d[\d,]*(?:\.\d+)?",
        r"\b\d+(?:,\d{3})+(?:\.\d+)?\b",
        r"\b\d+(?:\.\d+)?\s?(?:users|customers|clients|projects|records|hours|days|months|years)\b"
    ]

    matches = []

    for pattern in patterns:
        matches.extend(re.findall(pattern, text or "", flags=re.I))

    return len(matches)


def detect_sections(text):
    normalized = normalize_text(text)

    patterns = {
        "professional_summary": (
            r"\b(professional summary|career summary|"
            r"summary|objective|profile)\b"
        ),
        "education": r"\b(education|academic background)\b",
        "technical_skills": r"\b(technical skills|skills|"
                            r"technologies|tech stack)\b",
        "projects": r"\b(projects|academic projects|personal projects)\b",
        "experience": r"\b(experience|internship|employment|"
                      r"work history|professional experience)\b",
        "certifications": r"\b(certifications|certificates|"
                          r"licenses)\b",
    }

    sections = {
        "contact_information": (
            extract_email(text) and extract_phone(text)
        )
    }

    for name, pattern in patterns.items():
        sections[name] = bool(re.search(pattern, normalized))

    return sections


# ---------------------------------------------------------
# RECOMMENDATIONS
# ---------------------------------------------------------

def build_priority_actions(
    missing_sections,
    missing_skills,
    content_quality,
    keyword_coverage
):
    actions = []

    if missing_sections:
        section = missing_sections[0].replace("_", " ")

        actions.append({
            "priority": "high",
            "title": f"Review your {section} section",
            "detail": (
                "Add this section if it is relevant to your background. "
                "Use a clear, standard heading so resume parsers can "
                "identify it more easily."
            )
        })

    if missing_skills:
        actions.append({
            "priority": "high",
            "title": "Review missing job skills",
            "detail": (
                "The job description mentions: "
                + ", ".join(missing_skills[:5])
                + ". Add a skill only if you genuinely have that knowledge "
                  "or experience."
            )
        })

    if keyword_coverage < 45:
        actions.append({
            "priority": "high",
            "title": "Improve job-specific keyword coverage",
            "detail": (
                "Review the job description and use relevant terminology "
                "naturally in your skills, projects and experience."
            )
        })

    if content_quality["quantified_achievements"] < 2:
        actions.append({
            "priority": "medium",
            "title": "Show measurable results",
            "detail": (
                "Where accurate, add numbers that demonstrate project "
                "scale, performance, users, time saved or results."
            )
        })

    if content_quality["action_verb_count"] < 4:
        actions.append({
            "priority": "medium",
            "title": "Strengthen project descriptions",
            "detail": (
                "Start relevant bullet points with specific action verbs "
                "such as developed, implemented, tested or optimized."
            )
        })

    if not actions:
        actions.append({
            "priority": "low",
            "title": "Fine-tune your resume",
            "detail": (
                "Prioritize the projects and experience most relevant "
                "to this particular job."
            )
        })

    return actions[:5]


def build_rewrite_suggestions(
    job_title,
    missing_skills,
    matched_skills
):
    primary_skill = (
        matched_skills[0] if matched_skills else "your strongest skill"
    )

    suggestions = [
        {
            "issue": "Generic professional summary",
            "before": "Hardworking student looking for an opportunity to grow.",
            "after": (
                f"Aspiring {job_title} with practical experience in "
                f"{primary_skill}. Interested in applying technical "
                "knowledge to solve real-world problems."
            )
        },
        {
            "issue": "Task-style project description",
            "before": "Worked on a project using technical skills.",
            "after": (
                f"Developed and tested a project using {primary_skill}. "
                "Describe the specific features you implemented, "
                "the tools you used and the outcome you achieved."
            )
        }
    ]

    if missing_skills:
        suggestions.append({
            "issue": "Job requirement not demonstrated",
            "before": "No clear evidence of some requested job skills.",
            "after": (
                "If you have relevant experience with "
                + ", ".join(missing_skills[:3])
                + ", demonstrate it through a genuine project, course "
                  "or practical example. Do not list skills you do not have."
            )
        })

    return suggestions


# ---------------------------------------------------------
# MAIN ATS ANALYSIS
# ---------------------------------------------------------

def analyze_resume(text: str, job_description: str = ""):

    if not text or not text.strip():
        return {
            "success": False,
            "message": "No readable resume text was provided."
        }

    job_description = (job_description or "").strip()

    resume = normalize_text(text)

    job_title = (
        extract_job_title(job_description)
        if job_description else "Target Role"
    )

    seniority = detect_seniority(job_description or text)

    email_found = extract_email(text)
    phone_found = extract_phone(text)

    contact_score = (
        (2.5 if email_found else 0)
        + (2.5 if phone_found else 0)
    )

    sections = detect_sections(text)

    section_score = (
        sum(sections.values()) / len(sections)
    ) * 10

    resume_skills = find_skills(text)
    job_skills = find_skills(job_description)

    hard_resume = find_skills(text, HARD_SKILLS)
    hard_job = find_skills(job_description, HARD_SKILLS)
    soft_resume = find_skills(text, SOFT_SKILLS)

    if job_skills:
        matched_skills = [
            skill for skill in job_skills
            if skill in resume_skills
        ]

        missing_skills = [
            skill for skill in job_skills
            if skill not in resume_skills
        ]

        skill_score = (
            len(matched_skills) / len(job_skills)
        ) * 25

    else:
        matched_skills = resume_skills
        missing_skills = []
        skill_score = min(len(resume_skills) / 8, 1) * 25

    job_keywords = extract_job_keywords(job_description)

    matched_keywords = [
        keyword for keyword in job_keywords
        if contains_phrase(resume, keyword)
    ]

    missing_keywords = [
        keyword for keyword in job_keywords
        if keyword not in matched_keywords
    ][:12]

    if job_keywords:
        keyword_score = (
            len(matched_keywords) / len(job_keywords)
        ) * 30
    else:
        keyword_score = 0

    keyword_coverage = round(
        (
            len(matched_keywords) / len(job_keywords) * 100
        ) if job_keywords else 0,
        1
    )

    experience_score = 15 if sections["experience"] else 0
    education_score = 10 if sections["education"] else 0

    word_count = len(re.findall(r"\b\w+\b", text))

    if 150 <= word_count <= 900:
        readability_score = 5
    elif word_count >= 80:
        readability_score = 3
    else:
        readability_score = 1

    verbs_found = count_action_verbs(text)
    metric_count = count_metrics(text)

    content_quality = {
        "word_count": word_count,
        "action_verbs_found": verbs_found,
        "action_verb_count": len(verbs_found),
        "quantified_achievements": metric_count,
        "summary_present": sections["professional_summary"],
        "ideal_length": 150 <= word_count <= 900
    }

    missing_sections = [
        section for section, found in sections.items()
        if not found
    ]

    # -----------------------------------------------------
    # GENERAL RESUME QUALITY MODE
    # -----------------------------------------------------

    if not job_description:
        return {
            "success": True,
            "job_description_required": True,
            "message": (
                "Provide a job description for job-specific ATS scoring."
            ),
            "resume_quality": {
                "contact_information": contact_score,
                "section_completeness": round(section_score, 2),
                "readability": readability_score
            },
            "sections_found": sections,
            "missing_sections": missing_sections,
            "skills_found": resume_skills,
            "total_skills_found": len(resume_skills),
            "content_quality": content_quality
        }

    # -----------------------------------------------------
    # JOB-SPECIFIC ATS SCORE
    # -----------------------------------------------------

    score_breakdown = {
        "job_keyword_match": round(keyword_score, 2),
        "relevant_skills": round(skill_score, 2),
        "experience": experience_score,
        "education": education_score,
        "section_completeness": round(section_score, 2),
        "contact_information": contact_score,
        "readability": readability_score
    }

    ats_score = min(100, round(sum(score_breakdown.values())))

    if ats_score >= 80:
        fit_label = "Excellent match"
        recruiter_verdict = (
            f"The resume has strong measured overlap with the "
            f"{job_title} job description. Review the remaining gaps "
            "before applying."
        )

    elif ats_score >= 65:
        fit_label = "Strong match"
        recruiter_verdict = (
            f"The resume has a good level of measured alignment with "
            f"{job_title}. Targeted improvements may strengthen it."
        )

    elif ats_score >= 45:
        fit_label = "Partial match"
        recruiter_verdict = (
            f"The resume has partial alignment with {job_title}. "
            "Review missing skills, keywords and relevant evidence."
        )

    else:
        fit_label = "Low match"
        recruiter_verdict = (
            f"The resume currently has limited measured alignment "
            f"with {job_title}. Tailor it using genuine relevant "
            "skills and project experience."
        )

    hard_matched = [
        skill for skill in hard_job
        if skill in hard_resume
    ]

    hard_missing = [
        skill for skill in hard_job
        if skill not in hard_resume
    ]

    ai_insights = [
        f"Detected target role: {job_title} ({seniority} seniority).",
        f"Measured job-keyword coverage: {keyword_coverage}%.",
        f"Found {len(matched_skills)} matching skills and "
        f"{len(missing_skills)} potential skill gaps.",
        f"Content scan found {len(verbs_found)} action verbs and "
        f"{metric_count} numeric expressions."
    ]

    if missing_skills:
        ai_insights.append(
            "Review these requested skills and add evidence only "
            "where you genuinely have the experience: "
            + ", ".join(missing_skills[:5]) + "."
        )
    else:
        ai_insights.append(
            "All detected job-description skills were found in the "
            "resume. Review whether the resume demonstrates them "
            "through relevant work or projects."
        )

    return {
        "success": True,
        "job_description_required": False,
        "ats_score": ats_score,
        "fit_label": fit_label,
        "job_title_detected": job_title,
        "seniority_detected": seniority,
        "recruiter_verdict": recruiter_verdict,
        "keyword_coverage": keyword_coverage,

        "score_breakdown": score_breakdown,

        "score_weights": {
            "job_keyword_match": 30,
            "relevant_skills": 25,
            "experience": 15,
            "education": 10,
            "section_completeness": 10,
            "contact_information": 5,
            "readability": 5
        },

        "sections_found": sections,
        "missing_sections": missing_sections,

        "skills_found": resume_skills,
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "hard_skills_matched": hard_matched,
        "hard_skills_missing": hard_missing,
        "soft_skills_found": soft_resume,

        "matched_keywords": matched_keywords,
        "missing_keywords": missing_keywords,

        "total_skills_found": len(resume_skills),
        "total_job_keywords": len(job_keywords),
        "matched_keyword_count": len(matched_keywords),

        "word_count": word_count,
        "content_quality": content_quality,

        "priority_actions": build_priority_actions(
            missing_sections,
            missing_skills,
            content_quality,
            keyword_coverage
        ),

        "ai_insights": ai_insights,

        "rewrite_suggestions": build_rewrite_suggestions(
            job_title,
            missing_skills,
            matched_skills
        )
    }