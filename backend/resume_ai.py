def clean(value):
    return " ".join(str(value or "").split()).strip()


def first_name(resume):
    name = clean(resume.get("name"))
    return name.split(" ")[0] if name else "This candidate"


def role_label(resume, target_role):
    return clean(target_role) or clean(resume.get("headline")) or "aspiring professional"


def skill_list(resume):
    return [item.strip() for item in clean(resume.get("skills")).split(",") if item.strip()]


def top_skills(resume, count=4):
    skills = skill_list(resume)
    return ", ".join(skills[:count]) if skills else "core technical skills"


def polish(text):
    value = clean(text)
    if not value:
        return ""
    if value[-1] not in ".!?":
        value += "."
    return value[0].upper() + value[1:]


def write_headline(resume, target_role):
    if clean(target_role):
        return clean(target_role)
    return "Junior Software Developer" if skill_list(resume) else "Motivated Professional"


def write_summary(resume, target_role, notes):
    name = first_name(resume)
    role = role_label(resume, target_role)
    skills = top_skills(resume)
    extra = polish(notes)
    text = (
        f"{name} is a {role} with hands-on experience in {skills}. "
        f"{extra + ' ' if extra else ''}"
        "Seeking an opportunity to contribute through clean work, fast learning and measurable results."
    )
    return {"text": polish(text), "variants": [polish(text)]}


def generate_section(section, resume, target_role="", notes=""):
    resume = resume or {}
    if section == "summary":
        result = write_summary(resume, target_role, notes)
        return {
            "section": section,
            "text": result["text"],
            "variants": result["variants"],
            "headline": write_headline(resume, target_role),
        }
    if section == "skills":
        skills = ", ".join(skill_list(resume) or ["Python", "SQL", "Git", "Communication"])
        return {"section": section, "text": skills, "variants": [skills]}
    if section == "all":
        summary = write_summary(resume, target_role, notes)
        return {
            "section": "all",
            "headline": write_headline(resume, target_role),
            "summary": summary["text"],
            "skills": ", ".join(skill_list(resume) or ["Python", "SQL", "Git"]),
            "achievements": polish(notes) or "Completed practical projects and collaborated effectively in team settings.",
            "variants": summary["variants"],
        }
    return {"section": section, "text": polish(notes)}
