import { useMemo, useState } from 'react'
import jsPDF from 'jspdf'
import { requestAiWrite } from './resumeAi'

const initialResume = {
  name: '',
  headline: '',
  email: '',
  phone: '',
  location: '',
  linkedin: '',
  github: '',
  portfolio: '',
  summary: '',
  education: [
    { degree: '', institution: '', year: '', score: '' }
  ],
  skills: '',
  projects: [
    { name: '', description: '', technologies: '', link: '' }
  ],
  experience: [
    { role: '', company: '', duration: '', description: '' }
  ],
  certifications: [
    { name: '', provider: '', year: '' }
  ],
  achievements: '',
}

const templates = [
  { id: 'classic', name: 'Corporate Classic', description: 'Traditional hiring-manager layout' },
  { id: 'modern', name: 'Modern Blue', description: 'Clean Canva-style professional' },
  { id: 'minimal', name: 'ATS Minimal', description: 'Parser-safe single column' },
  { id: 'executive', name: 'Executive', description: 'Navy banner and gold rules' },
  { id: 'creative', name: 'Creative Sidebar', description: 'Bold left panel like Canva' },
  { id: 'elegant', name: 'Editorial', description: 'Serif headings, burgundy accents' },
  { id: 'sidebar', name: 'Midnight Split', description: 'Dark rail and light content' },
  { id: 'compact', name: 'Tech Compact', description: 'Dense pills and teal lines' },
]

const templateLines = {
  classic: '#1e293b',
  modern: '#2563eb',
  minimal: '#111827',
  executive: '#c5a46e',
  creative: '#7c3aed',
  elegant: '#881e46',
  sidebar: '#0f2744',
  compact: '#0d9488',
}

const lineColors = [
  '#172554', '#2563eb', '#0d9488', '#881e46',
  '#b45309', '#7c3aed', '#111827', '#c5a46e'
]

const aiTabs = [
  { id: 'personal', label: 'Personal' },
  { id: 'summary', label: 'Summary' },
  { id: 'education', label: 'Education' },
  { id: 'skills', label: 'Skills' },
  { id: 'projects', label: 'Projects' },
  { id: 'experience', label: 'Experience' },
  { id: 'certifications', label: 'Certifications' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'all', label: 'Fill All' },
]

function hexToRgb(hex) {
  const value = hex.replace('#', '')
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16)
  ]
}

function LiveText({ value, placeholder, onChange, multiline, className = '' }) {
  if (multiline) {
    const rows = Math.max(2, String(value || '').split('\n').length)
    return (
      <textarea
        className={`rb-live-input ${className}`}
        value={value}
        placeholder={placeholder}
        rows={rows}
        onChange={event => onChange(event.target.value)}
      />
    )
  }

  return (
    <input
      className={`rb-live-input ${className}`}
      value={value}
      placeholder={placeholder}
      onChange={event => onChange(event.target.value)}
    />
  )
}

function ResumeBuilder() {
  const [resume, setResume] = useState(initialResume)
  const [template, setTemplate] = useState('classic')
  const [lineColor, setLineColor] = useState(templateLines.classic)
  const [activeSection, setActiveSection] = useState('summary')
  const [targetRole, setTargetRole] = useState('')
  const [aiNotes, setAiNotes] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const [aiVariants, setAiVariants] = useState([])

  const updateField = (field, value) => {
    setResume(prev => ({ ...prev, [field]: value }))
  }

  const updateList = (section, index, field, value) => {
    setResume(prev => ({
      ...prev,
      [section]: prev[section].map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      ),
    }))
  }

  const addItem = (section, emptyItem) => {
    setResume(prev => ({
      ...prev,
      [section]: [...prev[section], emptyItem],
    }))
  }

  const removeItem = (section, index) => {
    setResume(prev => ({
      ...prev,
      [section]: prev[section].length === 1
        ? prev[section]
        : prev[section].filter((_, i) => i !== index),
    }))
  }

  const applyAiResult = (data) => {
    setResume(prev => {
      const next = { ...prev }
      if (data.headline) next.headline = data.headline
      if (data.location && !next.location) next.location = data.location
      if (data.section === 'summary' && data.text) next.summary = data.text
      if (data.section === 'skills' && data.text) next.skills = data.text
      if (data.section === 'achievements' && data.text) next.achievements = data.text
      if (data.section === 'education' && data.items) next.education = data.items
      if (data.section === 'projects' && data.items) next.projects = data.items
      if (data.section === 'experience' && data.items) next.experience = data.items
      if (data.section === 'certifications' && data.items) next.certifications = data.items
      if (data.section === 'all') {
        if (data.summary) next.summary = data.summary
        if (data.skills) next.skills = data.skills
        if (data.education) next.education = data.education
        if (data.projects) next.projects = data.projects
        if (data.experience) next.experience = data.experience
        if (data.certifications) next.certifications = data.certifications
        if (data.achievements) next.achievements = data.achievements
      }
      return next
    })
    setAiVariants(data.variants || (data.text ? [data.text] : []))
  }

  const runAi = async (section = activeSection) => {
    setAiLoading(true)
    setAiError('')
    try {
      const data = await requestAiWrite({
        section,
        resume,
        target_role: targetRole,
        notes: aiNotes
      })
      applyAiResult(data)
    } catch (error) {
      setAiError(error.message || 'AI writing failed.')
    } finally {
      setAiLoading(false)
    }
  }

  const completion = useMemo(() => {
    const checks = [
      resume.name,
      resume.email,
      resume.phone,
      resume.summary,
      resume.education.some(item => item.degree || item.institution),
      resume.skills,
      resume.projects.some(item => item.name || item.description),
    ]
    return Math.round((checks.filter(Boolean).length / checks.length) * 100)
  }, [resume])

  const downloadPDF = () => {
    if (!resume.name.trim()) {
      alert('Please enter your name before downloading.')
      return
    }

    const doc = new jsPDF()
    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    const margin = 17
    const contentWidth = pageWidth - margin * 2
    const accent = hexToRgb(lineColor)
    let y = 20

    const addPageIfNeeded = (height = 12) => {
      if (y + height > pageHeight - 17) {
        doc.addPage()
        y = 20
      }
    }

    const addSection = (heading, content) => {
      if (!content?.trim()) return
      addPageIfNeeded(20)
      y += 5
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(11)
      doc.setTextColor(...accent)
      doc.text(heading.toUpperCase(), margin, y)
      y += 2
      doc.setDrawColor(...accent)
      doc.line(margin, y, pageWidth - margin, y)
      y += 6
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9.5)
      doc.setTextColor(45, 55, 72)
      doc.splitTextToSize(content, contentWidth).forEach(line => {
        addPageIfNeeded(6)
        doc.text(line, margin, y)
        y += 5
      })
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(23)
    doc.setTextColor(...accent)
    doc.text(resume.name, margin, y)
    y += 7

    if (resume.headline.trim()) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(11)
      doc.text(resume.headline, margin, y)
      y += 7
    }

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(80, 80, 80)

    const contacts = [
      resume.email,
      resume.phone,
      resume.location,
      resume.linkedin,
      resume.github,
      resume.portfolio,
    ].filter(Boolean).join(' | ')

    doc.splitTextToSize(contacts, contentWidth).forEach(line => {
      addPageIfNeeded(6)
      doc.text(line, margin, y)
      y += 5
    })

    addSection('Professional Summary', resume.summary)
    addSection(
      'Education',
      resume.education
        .filter(item => Object.values(item).some(Boolean))
        .map(item => [item.degree, item.institution, item.year, item.score].filter(Boolean).join(' | '))
        .join('\n')
    )
    addSection('Technical Skills', resume.skills)
    addSection(
      'Projects',
      resume.projects
        .filter(item => Object.values(item).some(Boolean))
        .map(item => [item.name, item.description, item.technologies, item.link].filter(Boolean).join('\n'))
        .join('\n\n')
    )
    addSection(
      'Work Experience',
      resume.experience
        .filter(item => Object.values(item).some(Boolean))
        .map(item => [item.role, item.company, item.duration, item.description].filter(Boolean).join('\n'))
        .join('\n\n')
    )
    addSection(
      'Certifications',
      resume.certifications
        .filter(item => Object.values(item).some(Boolean))
        .map(item => [item.name, item.provider, item.year].filter(Boolean).join(' | '))
        .join('\n')
    )
    addSection('Achievements', resume.achievements)
    doc.save(`${resume.name.trim().replace(/\s+/g, '_')}_Resume.pdf`)
  }

  const skillChips = resume.skills
    .split(',')
    .map(skill => skill.trim())
    .filter(Boolean)

  return (
    <div className="rb-page">
      <div className="rb-topbar">
        <div>
          <h1>Resume Studio</h1>
          <p>Type directly on the live resume. Use AI tabs to fill each section professionally.</p>
        </div>
        <button className="rb-download" onClick={downloadPDF}>
          Download PDF
        </button>
      </div>

      <div className="rb-completion">
        <div>
          <strong>Resume completion</strong>
          <span>{completion}%</span>
        </div>
        <div className="rb-progress">
          <span style={{ width: `${completion}%` }} />
        </div>
      </div>

      <div className="rb-template-picker">
        <strong>Choose a template</strong>
        <div className="rb-template-options">
          {templates.map(item => (
            <button
              key={item.id}
              type="button"
              className={template === item.id ? 'active' : ''}
              onClick={() => {
                setTemplate(item.id)
                setLineColor(templateLines[item.id])
              }}
            >
              <span className={`rb-thumb rb-thumb-${item.id}`} />
              <strong>{item.name}</strong>
              <small>{item.description}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="rb-workspace">
        <div className="rb-editor">
          <div className="rb-form-card">
            <h2>AI Writer</h2>
            <p>
              Pick a section, add a target role, then generate professional wording.
              You can still click the live resume and type with your keyboard.
            </p>

            <nav className="rb-section-nav">
              {aiTabs.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  className={activeSection === tab.id ? 'active' : ''}
                  onClick={() => setActiveSection(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            <label className="rb-field">
              <span>Target role</span>
              <input
                value={targetRole}
                placeholder="e.g. Junior Python Developer"
                onChange={event => setTargetRole(event.target.value)}
              />
            </label>

            <label className="rb-field">
              <span>AI notes for this section</span>
              <textarea
                rows={4}
                value={aiNotes}
                placeholder="Paste rough points, skills, or what you want the AI to mention..."
                onChange={event => setAiNotes(event.target.value)}
              />
            </label>

            <div className="rb-ai-actions">
              <button className="rb-primary" type="button" onClick={() => runAi()} disabled={aiLoading}>
                {aiLoading ? 'Writing...' : `Write ${aiTabs.find(tab => tab.id === activeSection)?.label || 'section'}`}
              </button>
              <button className="rb-secondary" type="button" onClick={() => runAi('all')} disabled={aiLoading}>
                Fill resume with AI
              </button>
            </div>

            {aiError && <p className="rb-ai-error">{aiError}</p>}

            {aiVariants.length > 0 && (
              <div className="rb-ai-variants">
                <strong>AI versions — click to insert</strong>
                {aiVariants.map(variant => (
                  <button
                    key={variant}
                    type="button"
                    className="rb-variant"
                    onClick={() => {
                      if (activeSection === 'skills') updateField('skills', variant)
                      else if (activeSection === 'achievements') updateField('achievements', variant)
                      else updateField('summary', variant)
                    }}
                  >
                    {variant}
                  </button>
                ))}
              </div>
            )}

            <div className="rb-color-row">
              <strong>Line and heading color</strong>
              <div className="rb-color-dots">
                {lineColors.map(color => (
                  <button
                    key={color}
                    type="button"
                    className={lineColor === color ? 'active' : ''}
                    style={{ background: color }}
                    onClick={() => setLineColor(color)}
                    aria-label={`Use ${color}`}
                  />
                ))}
                <input
                  type="color"
                  value={lineColor}
                  onChange={event => setLineColor(event.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rb-preview-panel">
          <div className="rb-preview-toolbar">
            <strong>Live Resume Editor</strong>
            <span>Click any line and type</span>
          </div>

          <div
            className={`rb-paper rb-live rb-template-${template}`}
            style={{ '--rb-line': lineColor, '--rb-accent': lineColor }}
          >
            <header className="rb-preview-header">
              <p className="rb-preview-kicker">Professional Resume</p>
              <LiveText
                className="rb-live-name"
                value={resume.name}
                placeholder="Your Name"
                onChange={value => updateField('name', value)}
              />
              <LiveText
                className="rb-live-headline"
                value={resume.headline}
                placeholder="Target role / headline"
                onChange={value => updateField('headline', value)}
              />
              <div className="rb-preview-contacts">
                <LiveText value={resume.email} placeholder="Email" onChange={value => updateField('email', value)} />
                <LiveText value={resume.phone} placeholder="Phone" onChange={value => updateField('phone', value)} />
                <LiveText value={resume.location} placeholder="City, Country" onChange={value => updateField('location', value)} />
                <LiveText value={resume.linkedin} placeholder="LinkedIn" onChange={value => updateField('linkedin', value)} />
                <LiveText value={resume.github} placeholder="GitHub" onChange={value => updateField('github', value)} />
                <LiveText value={resume.portfolio} placeholder="Portfolio" onChange={value => updateField('portfolio', value)} />
              </div>
            </header>

            <div className="rb-preview-main">
              <section className="rb-preview-section">
                <h3>Professional Summary</h3>
                <LiveText
                  multiline
                  value={resume.summary}
                  placeholder="Click here and type your professional summary, or generate it with AI."
                  onChange={value => updateField('summary', value)}
                />
              </section>

              <section className="rb-preview-section">
                <h3>Education</h3>
                {resume.education.map((item, index) => (
                  <div key={index} className="rb-preview-entry">
                    <LiveText value={item.degree} placeholder="Degree / course" onChange={value => updateList('education', index, 'degree', value)} />
                    <LiveText value={item.institution} placeholder="Institution" onChange={value => updateList('education', index, 'institution', value)} />
                    <LiveText value={item.year} placeholder="Year" onChange={value => updateList('education', index, 'year', value)} />
                    <LiveText value={item.score} placeholder="CGPA / score" onChange={value => updateList('education', index, 'score', value)} />
                    {resume.education.length > 1 && (
                      <button type="button" className="rb-paper-add" onClick={() => removeItem('education', index)}>Remove</button>
                    )}
                  </div>
                ))}
                <button type="button" className="rb-paper-add" onClick={() => addItem('education', { degree: '', institution: '', year: '', score: '' })}>+ Add education</button>
              </section>

              <section className="rb-preview-section">
                <h3>Technical Skills</h3>
                <LiveText
                  multiline
                  value={resume.skills}
                  placeholder="Python, SQL, React, Communication"
                  onChange={value => updateField('skills', value)}
                />
                {skillChips.length > 0 && (
                  <div className="rb-skill-row">
                    {skillChips.map(skill => (
                      <span className="rb-skill-chip" key={skill}>{skill}</span>
                    ))}
                  </div>
                )}
              </section>

              <section className="rb-preview-section">
                <h3>Projects</h3>
                {resume.projects.map((item, index) => (
                  <div key={index} className="rb-preview-entry">
                    <LiveText value={item.name} placeholder="Project name" onChange={value => updateList('projects', index, 'name', value)} />
                    <LiveText multiline value={item.description} placeholder="What you built and the result" onChange={value => updateList('projects', index, 'description', value)} />
                    <LiveText value={item.technologies} placeholder="Technologies" onChange={value => updateList('projects', index, 'technologies', value)} />
                    <LiveText value={item.link} placeholder="Project link" onChange={value => updateList('projects', index, 'link', value)} />
                    {resume.projects.length > 1 && (
                      <button type="button" className="rb-paper-add" onClick={() => removeItem('projects', index)}>Remove</button>
                    )}
                  </div>
                ))}
                <button type="button" className="rb-paper-add" onClick={() => addItem('projects', { name: '', description: '', technologies: '', link: '' })}>+ Add project</button>
              </section>

              <section className="rb-preview-section">
                <h3>Work Experience</h3>
                {resume.experience.map((item, index) => (
                  <div key={index} className="rb-preview-entry">
                    <LiveText value={item.role} placeholder="Job title" onChange={value => updateList('experience', index, 'role', value)} />
                    <LiveText value={item.company} placeholder="Company" onChange={value => updateList('experience', index, 'company', value)} />
                    <LiveText value={item.duration} placeholder="Duration" onChange={value => updateList('experience', index, 'duration', value)} />
                    <LiveText multiline value={item.description} placeholder="Responsibilities and impact" onChange={value => updateList('experience', index, 'description', value)} />
                    {resume.experience.length > 1 && (
                      <button type="button" className="rb-paper-add" onClick={() => removeItem('experience', index)}>Remove</button>
                    )}
                  </div>
                ))}
                <button type="button" className="rb-paper-add" onClick={() => addItem('experience', { role: '', company: '', duration: '', description: '' })}>+ Add experience</button>
              </section>

              <section className="rb-preview-section">
                <h3>Certifications</h3>
                {resume.certifications.map((item, index) => (
                  <div key={index} className="rb-preview-entry">
                    <LiveText value={item.name} placeholder="Certification name" onChange={value => updateList('certifications', index, 'name', value)} />
                    <LiveText value={item.provider} placeholder="Issuer" onChange={value => updateList('certifications', index, 'provider', value)} />
                    <LiveText value={item.year} placeholder="Year" onChange={value => updateList('certifications', index, 'year', value)} />
                    {resume.certifications.length > 1 && (
                      <button type="button" className="rb-paper-add" onClick={() => removeItem('certifications', index)}>Remove</button>
                    )}
                  </div>
                ))}
                <button type="button" className="rb-paper-add" onClick={() => addItem('certifications', { name: '', provider: '', year: '' })}>+ Add certification</button>
              </section>

              <section className="rb-preview-section">
                <h3>Achievements</h3>
                <LiveText
                  multiline
                  value={resume.achievements}
                  placeholder="Awards, leadership and results"
                  onChange={value => updateField('achievements', value)}
                />
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ResumeBuilder
