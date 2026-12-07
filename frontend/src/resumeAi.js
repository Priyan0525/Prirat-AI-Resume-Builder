const ACTION_VERBS = [
  'Built', 'Developed', 'Designed', 'Implemented', 'Led',
  'Improved', 'Automated', 'Delivered', 'Optimized', 'Created'
]

function clean(value) {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function firstName(resume) {
  return clean(resume.name).split(' ')[0] || 'This candidate'
}

function roleLabel(resume, targetRole) {
  return clean(targetRole) || clean(resume.headline) || 'aspiring professional'
}

function skillList(resume) {
  return clean(resume.skills)
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
}

function topSkills(resume, count = 4) {
  const skills = skillList(resume)
  return skills.slice(0, count).join(', ') || 'core technical skills'
}

function latestEducation(resume) {
  const item = (resume.education || []).find(entry =>
    clean(entry.degree) || clean(entry.institution)
  )
  if (!item) return ''
  return [item.degree, item.institution].map(clean).filter(Boolean).join(', ')
}

function latestProject(resume) {
  return (resume.projects || []).find(entry =>
    clean(entry.name) || clean(entry.description)
  )
}

function polishSentence(text) {
  const value = clean(text)
  if (!value) return ''
  const ended = /[.!?]$/.test(value) ? value : `${value}.`
  return ended.charAt(0).toUpperCase() + ended.slice(1)
}

function uniqueSkills(list) {
  const seen = new Set()
  return list.filter(item => {
    const key = item.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function writeHeadline(resume, targetRole) {
  if (clean(targetRole)) return clean(targetRole)
  const skills = skillList(resume)
  if (skills.some(item => /python|java|react|data/i.test(item))) {
    return 'Junior Software Developer'
  }
  return 'Motivated Professional'
}

export function writeSummary(resume, targetRole, notes) {
  const name = firstName(resume)
  const role = roleLabel(resume, targetRole)
  const skills = topSkills(resume)
  const education = latestEducation(resume)
  const project = latestProject(resume)
  const extra = clean(notes)

  const variants = [
    `${name} is a ${role} with hands-on experience in ${skills}. ${education ? `Academic background includes ${education}. ` : ''}${project ? `Recently built ${project.name || 'a practical project'} to apply these skills in a real workflow. ` : ''}Seeking an opportunity to contribute through clean work, fast learning and measurable results.`,
    `Results-focused ${role} skilled in ${skills}. ${name} combines academic training${education ? ` from ${education}` : ''} with practical project work to solve real problems. ${extra ? polishSentence(extra) + ' ' : ''}Ready to add value from day one in a professional team environment.`,
    `Passionate ${role} with a foundation in ${skills}. ${name} communicates clearly, learns quickly and turns classroom knowledge into working solutions. ${project ? `Highlighted work: ${project.name}. ` : ''}Open to internships and entry-level roles where quality and ownership matter.`
  ].map(item => polishSentence(item.replace(/\s+/g, ' ')))

  return { text: variants[0], variants }
}

export function writeSkills(resume, targetRole, notes) {
  const current = skillList(resume)
  const extras = clean(notes)
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)

  const role = roleLabel(resume, targetRole).toLowerCase()
  const suggested = []
  if (role.includes('python') || role.includes('data') || role.includes('developer')) {
    suggested.push('Python', 'SQL', 'Git', 'Problem Solving', 'Communication')
  }
  if (role.includes('web') || role.includes('frontend') || role.includes('react')) {
    suggested.push('HTML', 'CSS', 'JavaScript', 'React')
  }
  if (role.includes('java')) {
    suggested.push('Java', 'OOP', 'SQL')
  }

  const merged = uniqueSkills([...current, ...extras, ...suggested])
  const text = merged.join(', ')
  return {
    text,
    variants: [
      text,
      merged.slice(0, 8).join(', '),
      ['Technical: ' + merged.slice(0, 5).join(', '), 'Professional: Communication, Teamwork, Problem Solving'].join(' | ')
    ]
  }
}

export function writeEducation(resume) {
  const items = (resume.education || []).map(item => ({
    ...item,
    degree: clean(item.degree) || 'Bachelor of Technology in Computer Science',
    institution: clean(item.institution) || 'University Name',
    year: clean(item.year) || '2023 - 2027',
    score: clean(item.score) || 'CGPA: 8.0 / 10'
  }))
  return { items }
}

export function writeExperience(resume, targetRole, notes) {
  const role = roleLabel(resume, targetRole)
  const items = (resume.experience || []).map((item, index) => {
    const title = clean(item.role) || (index === 0 ? role : 'Intern')
    const company = clean(item.company) || 'Organization Name'
    const duration = clean(item.duration) || 'Present'
    const base = clean(item.description) || clean(notes)
    const description = base
      ? `${ACTION_VERBS[index % ACTION_VERBS.length]} ${base.replace(/^[A-Z]/, char => char.toLowerCase())}`
      : `${ACTION_VERBS[index % ACTION_VERBS.length]} assigned features, collaborated with teammates, documented progress and delivered work on schedule using ${topSkills(resume, 3)}.`
    return {
      ...item,
      role: title,
      company,
      duration,
      description: polishSentence(description)
    }
  })
  return { items }
}

export function writeProjects(resume, targetRole, notes) {
  const skills = topSkills(resume, 3)
  const items = (resume.projects || []).map((item, index) => {
    const name = clean(item.name) || `${roleLabel(resume, targetRole)} Project`
    const technologies = clean(item.technologies) || skills
    const description = polishSentence(
      clean(item.description) ||
      clean(notes) ||
      `${ACTION_VERBS[index % ACTION_VERBS.length]} a working ${name} using ${technologies}, focusing on clean structure, practical features and clear documentation.`
    )
    return {
      ...item,
      name,
      technologies,
      description,
      link: clean(item.link)
    }
  })
  return { items }
}

export function writeCertifications(resume) {
  const items = (resume.certifications || []).map(item => ({
    ...item,
    name: clean(item.name) || 'Professional Certification',
    provider: clean(item.provider) || 'Issuing Organization',
    year: clean(item.year) || '2025'
  }))
  return { items }
}

export function writeAchievements(resume, notes) {
  const current = clean(resume.achievements)
  const extra = clean(notes)
  const text = [
    current,
    extra,
    'Recognized for consistent academic performance, teamwork and completing practical technical projects on time.'
  ].filter(Boolean)[0]
  return {
    text: polishSentence(text),
    variants: [
      polishSentence(text),
      'Completed hands-on projects, collaborated in team assignments and maintained a strong record of timely delivery.',
      'Awarded for academic consistency and active participation in technical and leadership activities.'
    ]
  }
}

export function writePersonal(resume, targetRole) {
  return {
    headline: writeHeadline(resume, targetRole),
    location: clean(resume.location) || 'City, Country'
  }
}

export function generateSection(section, resume, targetRole = '', notes = '') {
  if (section === 'summary') {
    const result = writeSummary(resume, targetRole, notes)
    return { section, text: result.text, variants: result.variants, headline: writeHeadline(resume, targetRole) }
  }
  if (section === 'skills') {
    const result = writeSkills(resume, targetRole, notes)
    return { section, text: result.text, variants: result.variants }
  }
  if (section === 'education') {
    return { section, ...writeEducation(resume) }
  }
  if (section === 'experience') {
    return { section, ...writeExperience(resume, targetRole, notes) }
  }
  if (section === 'projects') {
    return { section, ...writeProjects(resume, targetRole, notes) }
  }
  if (section === 'certifications') {
    return { section, ...writeCertifications(resume) }
  }
  if (section === 'achievements') {
    const result = writeAchievements(resume, notes)
    return { section, text: result.text, variants: result.variants }
  }
  if (section === 'personal') {
    return { section, ...writePersonal(resume, targetRole) }
  }
  if (section === 'all') {
    const summary = writeSummary(resume, targetRole, notes)
    const skills = writeSkills(resume, targetRole, notes)
    return {
      section: 'all',
      headline: writeHeadline(resume, targetRole),
      summary: summary.text,
      skills: skills.text,
      education: writeEducation(resume).items,
      projects: writeProjects(resume, targetRole, notes).items,
      experience: writeExperience(resume, targetRole, notes).items,
      certifications: writeCertifications(resume).items,
      achievements: writeAchievements(resume, notes).text,
      variants: summary.variants
    }
  }
  return { section, text: '' }
}

export async function requestAiWrite(payload) {
  try {
    const response = await fetch('http://127.0.0.1:8000/ai-write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    if (!response.ok) throw new Error('AI service unavailable')
    const data = await response.json()
    if (!data?.success) throw new Error('AI service unavailable')
    return data
  } catch {
    return {
      success: true,
      source: 'local',
      ...generateSection(payload.section, payload.resume, payload.target_role, payload.notes)
    }
  }
}
