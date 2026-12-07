import { useMemo, useRef, useState } from 'react'
import { uploadResumeForAnalysis } from './atsApi'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'keywords', label: 'Keywords' },
  { id: 'skills', label: 'Skills' },
  { id: 'content', label: 'Content' },
  { id: 'coach', label: 'AI Coach' }
]

const BREAKDOWN_MAX = {
  job_keyword_match: 30,
  relevant_skills: 25,
  experience: 15,
  education: 10,
  section_completeness: 10,
  contact_information: 5,
  readability: 5
}

function formatLabel(value) {
  return String(value || '').replaceAll('_', ' ')
}

function scoreTone(score) {
  if (score >= 75) {
    return { color: '#16a34a', label: 'Strong Job Match' }
  }
  if (score >= 50) {
    return { color: '#d97706', label: 'Needs Improvement' }
  }
  return { color: '#dc2626', label: 'Low Job Match' }
}

function ATSAnalyzer() {
  const fileInputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [jobTitle, setJobTitle] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [tab, setTab] = useState('overview')
  const [copied, setCopied] = useState(false)

  const chooseFile = (nextFile) => {
    if (!nextFile) {
      setFile(null)
      return
    }

    const isPdf =
      nextFile.type === 'application/pdf' ||
      nextFile.name.toLowerCase().endsWith('.pdf')

    if (!isPdf) {
      setError('Please upload a PDF resume.')
      setFile(null)
      return
    }

    setFile(nextFile)
    setResult(null)
    setError('')
  }

  const analyzeResume = async () => {
    if (!file) {
      setError('Please select a PDF resume first.')
      return
    }

    if (!jobDescription.trim()) {
      setError('Please paste the job description first.')
      return
    }

    setLoading(true)
    setError('')
    setResult(null)
    setTab('overview')

    try {
      const data = await uploadResumeForAnalysis(
        file,
        jobDescription,
        jobTitle
      )
      setResult(data)
    } catch (err) {
      setError(err.message || 'Resume analysis failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const analysis = result?.analysis
  const aiAnalysis = analysis?.ai_analysis
  const score = analysis?.ats_score ?? 0
  const tone = scoreTone(score)
  const coverage = analysis?.keyword_coverage ?? (
    analysis?.total_job_keywords
      ? Math.round(
          ((analysis.matched_keyword_count || 0) /
            analysis.total_job_keywords) * 1000
        ) / 10
      : 0
  )

  const skillsLine = useMemo(() => {
    const matched = analysis?.matched_skills || []
    const missing = (analysis?.missing_skills || []).slice(0, 4)
    return [...matched, ...missing].join(', ')
  }, [analysis])

  const copySkillsLine = async () => {
    if (!skillsLine) return
    try {
      await navigator.clipboard.writeText(skillsLine)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="ats-page">
      <div className="ats-heading">
        <p className="ats-kicker">AI Resume Intelligence</p>
        <h1>ATS Resume Analyzer</h1>
        <p>
          Score your resume against a real job description the way a modern ATS
          and recruiter would: keywords, skills, structure, and impact.
        </p>
      </div>

      <div className="ats-upload-card">
        <h2>1. Upload your resume</h2>
        <p>PDF only. Keep formatting simple so ATS parsers can read it.</p>

        <div
          className={`ats-dropzone${dragOver ? ' is-active' : ''}${file ? ' has-file' : ''}`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragOver(false)
            chooseFile(event.dataTransfer.files?.[0] || null)
          }}
        >
          <strong>{file ? file.name : 'Drop PDF here or click to browse'}</strong>
          <span>
            {file
              ? `${Math.max(1, Math.round(file.size / 1024))} KB selected`
              : 'One file, text-based PDF works best'}
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          hidden
          onChange={(event) => {
            chooseFile(event.target.files?.[0] || null)
            event.target.value = ''
          }}
        />

        {file && (
          <p className="ats-file-name">Selected file: {file.name}</p>
        )}

        <h2 className="ats-job-heading">2. Target job</h2>
        <p>
          Add the role title and paste the full posting. The AI engine uses both
          to tailor scoring and rewrite examples.
        </p>

        <input
          className="ats-title-input"
          type="text"
          placeholder="Job title, e.g. Junior Python Developer"
          value={jobTitle}
          onChange={(event) => {
            setJobTitle(event.target.value)
            setResult(null)
            setError('')
          }}
        />

        <textarea
          className="ats-job-input"
          placeholder="Paste the complete job description here..."
          value={jobDescription}
          onChange={(event) => {
            setJobDescription(event.target.value)
            setResult(null)
            setError('')
          }}
          rows={7}
        />

        <button onClick={analyzeResume} disabled={loading}>
          {loading ? 'Analyzing Resume...' : 'Analyze Resume'}
        </button>

        {loading && (
          <div className="ats-progress">
            <span>Reading PDF</span>
            <span>Matching job keywords</span>
            <span>Generating AI coaching</span>
          </div>
        )}

        {error && <p className="ats-error">{error}</p>}
      </div>

      {analysis && (
        <div className="ats-results ats-results-advanced">
          <h2>Resume Analysis Report</h2>

          <div className="ats-tabs">
            {TABS.map((item) => (
              <button
                key={item.id}
                className={tab === item.id ? 'is-active' : ''}
                type="button"
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <>
              {analysis.ats_score !== undefined ? (
                <>
                  <div className="ats-score-card">
                    <h3>Job-Specific ATS Score</h3>
                    <div className="ats-score-layout">
                      <div
                        className="ats-score-circle"
                        style={{
                          background: `conic-gradient(${tone.color} ${score * 3.6}deg, #e2e8f0 0deg)`
                        }}
                      >
                        <div className="ats-score-inner">
                          <strong>{score}</strong>
                          <span>/100</span>
                        </div>
                      </div>

                      <div className="ats-score-info">
                        <h4>{analysis.fit_label || tone.label}</h4>
                        <p>
                          {analysis.recruiter_verdict ||
                            'Your resume has been evaluated against the job description using our weighted ATS-style scoring model.'}
                        </p>
                        <span className="ats-file-name">
                          {result.filename}
                          {analysis.job_title_detected
                            ? ` Â· ${analysis.job_title_detected}`
                            : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="ats-metric-row">
                    <div className="ats-metric">
                      <span>Keyword coverage</span>
                      <strong>{coverage}%</strong>
                    </div>
                    <div className="ats-metric">
                      <span>Matched skills</span>
                      <strong>{analysis.matched_skills?.length ?? 0}</strong>
                    </div>
                    <div className="ats-metric">
                      <span>Missing skills</span>
                      <strong>{analysis.missing_skills?.length ?? 0}</strong>
                    </div>
                    <div className="ats-metric">
                      <span>Word count</span>
                      <strong>{analysis.word_count ?? analysis.content_quality?.word_count ?? 0}</strong>
                    </div>
                  </div>

                  <div className="ats-result-card">
                    <h3>Score Breakdown</h3>
                    {Object.entries(analysis.score_breakdown || {}).map(
                      ([category, points]) => {
                        const max =
                          analysis.score_weights?.[category] ||
                          BREAKDOWN_MAX[category] ||
                          30
                        const width = Math.min(100, (Number(points) / max) * 100)
                        return (
                          <div className="ats-breakdown-item ats-breakdown-bar" key={category}>
                            <div className="ats-breakdown-head">
                              <span>{formatLabel(category)}</span>
                              <strong>{points} / {max}</strong>
                            </div>
                            <div className="ats-bar-track">
                              <div className="ats-bar-fill" style={{ width: `${width}%` }} />
                            </div>
                          </div>
                        )
                      }
                    )}
                  </div>
                </>
              ) : (
                <div className="ats-result-card">
                  <h3>Resume Quality Check</h3>
                  <p>{analysis.message}</p>
                </div>
              )}

              {analysis.priority_actions?.length > 0 && (
                <div className="ats-result-card">
                  <h3>Priority Fixes</h3>
                  {analysis.priority_actions.map((action) => (
                    <div className="ats-action" key={action.title}>
                      <em className={`ats-priority ${action.priority}`}>
                        {action.priority}
                      </em>
                      <div>
                        <strong>{action.title}</strong>
                        <p>{action.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'keywords' && (
            <>
              <div className="ats-result-card">
                <h3>Job Keyword Analysis</h3>
                <p>
                  Matched keywords: {analysis.matched_keyword_count ?? 0}
                  {' / '}
                  {analysis.total_job_keywords ?? 0}
                </p>
                <div className="ats-skill-list">
                  {(analysis.matched_keywords || []).map((keyword) => (
                    <span className="ats-skill-badge" key={`m-${keyword}`}>
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>

              <div className="ats-result-card">
                <h3>Missing Keywords To Add</h3>
                <p>
                  Use the employer&apos;s exact wording only if it is true for your experience.
                </p>
                <div className="ats-skill-list">
                  {(analysis.missing_keywords || []).length > 0 ? (
                    analysis.missing_keywords.map((keyword) => (
                      <span className="ats-skill-badge ats-skill-missing" key={`x-${keyword}`}>
                        {keyword}
                      </span>
                    ))
                  ) : (
                    <p>No major keyword gaps detected.</p>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'skills' && (
            <div className="ats-result-card">
              <h3>Skills Analysis</h3>
              <div className="ats-skill-list">
                {analysis.skills_found?.length > 0 ? (
                  analysis.skills_found.map((skill) => (
                    <span className="ats-skill-badge" key={skill}>
                      {skill}
                    </span>
                  ))
                ) : (
                  <p>No matching skills detected.</p>
                )}
              </div>
              <p>Total skills detected: {analysis.total_skills_found ?? 0}</p>

              {analysis.matched_skills && (
                <>
                  <h3>Matched Job Skills</h3>
                  <p>
                    {analysis.matched_skills.length > 0
                      ? analysis.matched_skills.join(', ')
                      : 'No matching job skills found.'}
                  </p>
                  <h3>Missing Job Skills</h3>
                  <p>
                    {analysis.missing_skills?.length > 0
                      ? analysis.missing_skills.join(', ')
                      : 'No missing job skills detected.'}
                  </p>
                </>
              )}

              {skillsLine && (
                <button className="ats-copy-btn" type="button" onClick={copySkillsLine}>
                  {copied ? 'Copied skills line' : 'Copy tailored skills line'}
                </button>
              )}
            </div>
          )}

          {tab === 'content' && (
            <>
              {analysis.sections_found && (
                <div className="ats-result-card">
                  <h3>Resume Section Analysis</h3>
                  <div className="ats-section-grid">
                    {Object.entries(analysis.sections_found).map(([section, found]) => (
                      <div className="ats-section-item" key={section}>
                        <span className={found ? 'ats-status found' : 'ats-status missing'}>
                          {found ? 'âœ“' : 'âœ•'}
                        </span>
                        <span>{formatLabel(section)}</span>
                        <strong className={found ? 'found-text' : 'missing-text'}>
                          {found ? 'Found' : 'Missing'}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="ats-result-card">
                <h3>Content Quality</h3>
                <p>
                  Action verbs found:{' '}
                  {analysis.content_quality?.action_verbs_found?.join(', ') ||
                    'few strong verbs detected'}
                </p>
                <p>
                  Quantified achievements:{' '}
                  {analysis.content_quality?.quantified_achievements ?? 0}
                </p>
                <p>
                  Professional summary:{' '}
                  {analysis.content_quality?.summary_present ? 'Found' : 'Missing'}
                </p>
              </div>
            </>
          )}

          {tab === 'coach' && (
            <>
              {analysis.ai_status === 'unavailable' && (
                <div className="ats-result-card">
                  <h3>AI coaching unavailable</h3>
                  <p>
                    The rule-based ATS results are available, but AI coaching
                    could not be completed for this request.
                  </p>
                </div>
              )}

              {aiAnalysis?.strengths?.length > 0 && (
                <div className="ats-result-card">
                  <h3>Resume Strengths</h3>
                  {aiAnalysis.strengths.map((strength) => (
                    <p key={strength}>{strength}</p>
                  ))}
                </div>
              )}

              {(aiAnalysis?.weaknesses || aiAnalysis?.skill_gaps)?.length > 0 && (
                <div className="ats-result-card">
                  <h3>Potential Skill Gaps</h3>
                  {(aiAnalysis.weaknesses || aiAnalysis.skill_gaps).map((gap, index) => (
                    <p key={gap.skill || gap.title || index}>
                      {typeof gap === 'string'
                        ? gap
                        : `${gap.skill || gap.title || 'Gap'}${gap.reason ? `: ${gap.reason}` : ''}`}
                    </p>
                  ))}
                </div>
              )}

              <div className="ats-result-card">
                <h3>AI Insights</h3>
                {aiAnalysis?.match_summary && <p>{aiAnalysis.match_summary}</p>}
                {(analysis.ai_insights || []).length > 0 ? (
                  analysis.ai_insights.map((insight) => (
                    <p key={insight}>{insight}</p>
                  ))
                ) : (
                  <p>No AI insights were returned by the backend.</p>
                )}
              </div>

              {aiAnalysis?.keyword_recommendations?.length > 0 && (
                <div className="ats-result-card">
                  <h3>Keyword Recommendations</h3>
                  {aiAnalysis.keyword_recommendations.map((keyword) => (
                    <p key={keyword}>{keyword}</p>
                  ))}
                </div>
              )}

              {aiAnalysis?.improvement_plan?.length > 0 && (
                <div className="ats-result-card">
                  <h3>Improvement Suggestions</h3>
                  {aiAnalysis.improvement_plan.map((suggestion) => (
                    <p key={suggestion}>{suggestion}</p>
                  ))}
                </div>
              )}

              <div className="ats-result-card">
                <h3>Rewrite Examples</h3>
                {(analysis.rewrite_suggestions || []).map((item) => (
                  <div className="ats-rewrite" key={item.issue}>
                    <strong>{item.issue}</strong>
                    <p><span>Before</span> {item.before}</p>
                    <p><span>After</span> {item.after}</p>
                  </div>
                ))}
                {(aiAnalysis?.rewrite_suggestions || []).map((item, index) => (
                  <div
                    className="ats-rewrite"
                    key={`${item.section || 'rewrite'}-${index}`}
                  >
                    <strong>{item.section || 'Suggested rewrite'}</strong>
                    {item.original_issue && <p>{item.original_issue}</p>}
                    {item.suggested_version && (
                      <p><span>Suggestion</span> {item.suggested_version}</p>
                    )}
                  </div>
                ))}
              </div>

              <div className="ats-result-card">
                <h3>Improvement Suggestions</h3>
                {analysis.missing_sections?.length > 0 ? (
                  analysis.missing_sections.map((section) => (
                    <div className="ats-suggestion" key={section}>
                      <span>!</span>
                      <p>
                        Consider adding a <strong>{formatLabel(section)}</strong>{' '}
                        section if relevant to your experience.
                      </p>
                    </div>
                  ))
                ) : (
                  <p>No missing sections were detected.</p>
                )}
                {analysis.missing_skills?.length > 0 && (
                  <p>
                    Consider highlighting relevant skills you genuinely possess:{' '}
                    {analysis.missing_skills.join(', ')}.
                  </p>
                )}
              </div>
            </>
          )}

          <p className="ats-disclaimer">
            This is a custom ATS-style analysis, not an official score from an
            employer&apos;s applicant tracking system.
          </p>
        </div>
      )}
    </div>
  )
}

export default ATSAnalyzer

