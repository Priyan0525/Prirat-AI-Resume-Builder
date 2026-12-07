
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchJobListings } from './jobApi'
import './JobMatching.css'

const SAVED_JOBS_KEY = 'ai_ats_saved_jobs'

const JOB_CATEGORIES = [
  'All jobs',
  'Fresher-friendly',
  'Internships',
  'Experienced'
]

const POSTING_PERIODS = [
  { label: 'Any time', value: 'all' },
  { label: 'Last 7 days', value: '7' },
  { label: 'Last 30 days', value: '30' },
  { label: 'Last 90 days', value: '90' }
]

function getJobId(job) {
  return `${job.source || ''}-${job.company || ''}-${job.id || job.application_url || job.title}`
}

function cleanDescription(description = '') {
  return description
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseDate(value) {
  if (!value) return null

  const date = new Date(value)

  return Number.isNaN(date.getTime()) ? null : date
}

function formatDate(value) {
  const date = parseDate(value)

  if (!date) return 'Date unavailable'

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}

function getJobCategory(job) {
  const title = job.title || ''
  const description = cleanDescription(job.description || '')
  const text = `${title} ${description}`.toLowerCase()

  if (/intern(ship)?|summer intern|co-op/i.test(title)) {
    return 'Internship'
  }

  if (
    /senior|staff engineer|principal|director|engineering manager|team lead/i.test(title)
  ) {
    return 'Experienced'
  }

  if (
    /fresher|entry.level|graduate|new grad|junior|trainee|early career/i.test(text)
  ) {
    return 'Fresher-friendly'
  }

  return 'General'
}

function isFresherFriendly(job) {
  return ['Internship', 'Fresher-friendly'].includes(getJobCategory(job))
}

function isExperienced(job) {
  return getJobCategory(job) === 'Experienced'
}

function getPostingAge(job) {
  const date = parseDate(job.posted_at)

  if (!date) return null

  return Math.floor(
    (Date.now() - date.getTime()) / (1000 * 60 * 60 * 24)
  )
}

function getSavedJobs() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_JOBS_KEY) || '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function JobMatching() {
  const [jobs, setJobs] = useState([])

  // Search controls
  const [search, setSearch] = useState('')
  const [companySearch, setCompanySearch] = useState('')
  const [location, setLocation] = useState('All locations')
  const [category, setCategory] = useState('All jobs')
  const [period, setPeriod] = useState('all')
  const [sort, setSort] = useState('newest')

  // Saved jobs and display controls
  const [savedJobs, setSavedJobs] = useState(getSavedJobs)
  const [showSavedOnly, setShowSavedOnly] = useState(false)
  const [expandedJobs, setExpandedJobs] = useState([])

  // API status
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [sourceErrors, setSourceErrors] = useState([])
  const activeLoad = useRef(false)

  // Load jobs from backend
  const loadJobs = useCallback(async (manualRefresh = false) => {
    if (activeLoad.current) return
    activeLoad.current = true

    try {
      if (manualRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }

      setError('')

      const data = await fetchJobListings()

      setJobs(data.jobs)
      setSourceErrors(
        Array.isArray(data.source_errors) ? data.source_errors : []
      )
      setLastUpdated(new Date())

    } catch (err) {
      setError(
        err.message ||
        'Unable to connect to the job service. Check whether your backend is running.'
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
      activeLoad.current = false
    }
  }, [])

  useEffect(() => {
    loadJobs()
  }, [loadJobs])

  // Save jobs in browser storage
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_JOBS_KEY, JSON.stringify(savedJobs))
    } catch {
      // The page remains usable if browser storage is unavailable.
    }
  }, [savedJobs])

  // Dynamic location list
  const locations = useMemo(() => {
    const uniqueLocations = new Set()

    jobs.forEach((job) => {
      if (job.location) {
        uniqueLocations.add(job.location.trim())
      }
    })

    return ['All locations', ...Array.from(uniqueLocations).sort()]
  }, [jobs])

  // Number of unique companies
  const companyCount = useMemo(() => {
    return new Set(
      jobs.map((job) => job.company).filter(Boolean)
    ).size
  }, [jobs])

  // Filter jobs
  const filteredJobs = useMemo(() => {
    const query = search.toLowerCase().trim()
    const companyQuery = companySearch.toLowerCase().trim()

    let results = jobs.filter((job) => {
      const description = cleanDescription(job.description || '')

      const searchableText = [
        job.title,
        job.company,
        job.location,
        description
      ].join(' ').toLowerCase()

      // General search: title, company, location and skills
      const matchesSearch =
        !query || searchableText.includes(query)

      // Dedicated company-name search
      const companyName = (job.company || '').toLowerCase()

      const matchesCompany =
        !companyQuery || companyName.includes(companyQuery)

      // Location filter
      const matchesLocation =
        location === 'All locations' || job.location === location

      // Experience category filter
      let matchesCategory = true

      if (category === 'Fresher-friendly') {
        matchesCategory = isFresherFriendly(job)
      } else if (category === 'Internships') {
        matchesCategory = getJobCategory(job) === 'Internship'
      } else if (category === 'Experienced') {
        matchesCategory = isExperienced(job)
      }

      // Posting date filter
      const age = getPostingAge(job)

      const matchesPeriod =
        period === 'all' ||
        (age !== null && age >= 0 && age <= Number(period))

      // Saved jobs filter
      const matchesSaved =
        !showSavedOnly || savedJobs.includes(getJobId(job))

      return (
        matchesSearch &&
        matchesCompany &&
        matchesLocation &&
        matchesCategory &&
        matchesPeriod &&
        matchesSaved
      )
    })

    results = [...results]

    // Sorting
    if (sort === 'newest') {
      results.sort((a, b) => {
        const dateA = parseDate(a.posted_at)?.getTime() || 0
        const dateB = parseDate(b.posted_at)?.getTime() || 0
        return dateB - dateA
      })
    } else if (sort === 'oldest') {
      results.sort((a, b) => {
        const dateA = parseDate(a.posted_at)?.getTime() || 0
        const dateB = parseDate(b.posted_at)?.getTime() || 0
        return dateA - dateB
      })
    } else if (sort === 'company') {
      results.sort((a, b) =>
        (a.company || '').localeCompare(b.company || '')
      )
    }

    return results
  }, [
    jobs,
    search,
    companySearch,
    location,
    category,
    period,
    sort,
    showSavedOnly,
    savedJobs
  ])

  // Save or unsave a job
  const toggleSaved = (job) => {
    const id = getJobId(job)

    setSavedJobs((previous) => {
      if (previous.includes(id)) {
        return previous.filter((savedId) => savedId !== id)
      }

      return [...previous, id]
    })
  }

  // Expand or hide job description
  const toggleExpanded = (job) => {
    const id = getJobId(job)

    setExpandedJobs((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    )
  }

  // Reset all filters
  const resetFilters = () => {
    setSearch('')
    setCompanySearch('')
    setLocation('All locations')
    setCategory('All jobs')
    setPeriod('all')
    setSort('newest')
    setShowSavedOnly(false)
  }

  // Recently posted jobs
  const recentJobCount = useMemo(() => {
    return jobs.filter((job) => {
      const age = getPostingAge(job)
      return age !== null && age >= 0 && age <= 7
    }).length
  }, [jobs])

  return (
    <main className="jm-page">

      {/* PAGE HEADER */}
      <section className="jm-header">
        <div>
          <span className="jm-eyebrow">
            CAREER INTELLIGENCE PLATFORM
          </span>

          <h1>AI Job Matching</h1>

          <p>
            Discover company opportunities across India and find roles
            that align with your career goals.
          </p>

          {lastUpdated && (
            <p className="jm-last-updated">
              Last retrieved: {lastUpdated.toLocaleTimeString('en-IN')}
            </p>
          )}
        </div>

        <div className="jm-header-actions">
          <span className="jm-live-status">
            <span className="jm-live-dot"></span>
            Public job-board feed
          </span>

          <button
            className="jm-btn"
            type="button"
            onClick={() => loadJobs(true)}
            disabled={loading || refreshing}
          >
            {refreshing ? 'Refreshing...' : '↻ Refresh jobs'}
          </button>
        </div>
      </section>

      {/* STATISTICS */}
      <section className="jm-stats">
        <div className="jm-stat-card">
          <span>Total jobs retrieved</span>
          <strong>{jobs.length}</strong>
        </div>

        <div className="jm-stat-card">
          <span>Companies checked</span>
          <strong>{companyCount}</strong>
        </div>

        <div className="jm-stat-card">
          <span>Posted in last 7 days</span>
          <strong>{recentJobCount}</strong>
        </div>
      </section>

      {/* SEARCH AND FILTERS */}
      <section className="jm-filter-panel">

        <div className="jm-search-box">
          <label htmlFor="jm-search">
            Search jobs, companies or skills
          </label>

          <input
            id="jm-search"
            type="search"
            placeholder="Example: Python, Java, Software Developer..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {/* NEW: DEDICATED COMPANY SEARCH */}
        <div className="jm-search-box">
          <label htmlFor="jm-company-search">
            Search by company name
          </label>

          <input
            id="jm-company-search"
            type="search"
            placeholder="Example: Google, Amazon, Zoho, Infosys..."
            value={companySearch}
            onChange={(event) => setCompanySearch(event.target.value)}
          />
        </div>

        <div className="jm-filter-field">
          <label htmlFor="jm-location">Location</label>

          <select
            id="jm-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          >
            {locations.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="jm-filter-field">
          <label htmlFor="jm-category">Experience category</label>

          <select
            id="jm-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {JOB_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="jm-filter-field">
          <label htmlFor="jm-period">Posted date</label>

          <select
            id="jm-period"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            {POSTING_PERIODS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div className="jm-filter-field">
          <label htmlFor="jm-sort">Sort results</label>

          <select
            id="jm-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="company">Company name</option>
          </select>
        </div>
      </section>

      {/* SAVED JOBS AND FILTER RESET */}
      <section className="jm-toolbar">
        <button
          type="button"
          className={showSavedOnly ? 'jm-btn jm-btn-active' : 'jm-btn'}
          onClick={() => setShowSavedOnly((value) => !value)}
        >
          {showSavedOnly
            ? '♥ Showing saved jobs'
            : `♡ Saved jobs (${savedJobs.length})`}
        </button>

        <button
          type="button"
          className="jm-reset-btn"
          onClick={resetFilters}
        >
          Clear all filters
        </button>
      </section>

      {/* API ERROR */}
      {!loading && error && (
        <section className="jm-message jm-error">
          <h3>
            {jobs.length > 0
              ? 'Unable to refresh job listings'
              : 'Unable to retrieve job listings'}
          </h3>

          <p>{error}</p>

          <button
            className="jm-btn"
            type="button"
            onClick={() => loadJobs(true)}
          >
            Retry connection
          </button>
        </section>
      )}

      {/* LOADING */}
      {loading && (
        <section className="jm-loading">
          <div className="jm-message">
            Retrieving job listings from company career boards...
          </div>
        </section>
      )}

      {/* RESULTS */}
      {!loading && (!error || jobs.length > 0) && (
        <>
          <section className="jm-results-heading">
            <div>
              <h2>
                {showSavedOnly
                  ? 'Your saved opportunities'
                  : 'Available opportunities'}
              </h2>

              <p>
                {filteredJobs.length} matching jobs found
              </p>
            </div>

            <span className="jm-results-count">
              {filteredJobs.length} results
            </span>
          </section>

          {filteredJobs.length === 0 ? (
            <section className="jm-message">
              <h3>{jobs.length === 0 ? 'No current job listings' : 'No matching jobs found'}</h3>

              <p>
                {jobs.length === 0
                  ? sourceErrors.length > 0
                    ? 'No listings were returned from the available feeds, and some company sources could not be checked. Refresh to try again.'
                    : 'The company feeds were checked successfully, but they currently have no listings matching India.'
                  : 'Try changing your company name, search terms or filters. Only companies with jobs in the retrieved feeds can return results.'}
              </p>

              <button
                className="jm-btn"
                type="button"
                onClick={resetFilters}
              >
                Reset filters
              </button>
            </section>
          ) : (
            <section className="jm-job-list">
              {filteredJobs.map((job) => {
                const id = getJobId(job)
                const isSaved = savedJobs.includes(id)
                const isExpanded = expandedJobs.includes(id)
                const description = cleanDescription(job.description || '')
                const categoryLabel = getJobCategory(job)
                const age = getPostingAge(job)

                return (
                  <article className="jm-job-card" key={id}>

                    <div className="jm-job-top">
                      <div>
                        <h3>
                          {job.title || 'Position title unavailable'}
                        </h3>

                        <p className="jm-company">
                          {job.company || 'Company not specified'}
                        </p>
                      </div>

                      <span className="jm-source">
                        {job.source || 'Job board'}
                      </span>
                    </div>

                    <div className="jm-job-details">
                      <span>
                        📍 {job.location || 'Location not specified'}
                      </span>

                      <span>
                        📅 {formatDate(job.posted_at)}
                      </span>

                      <span>
                        Category: {categoryLabel}
                      </span>
                    </div>

                    <div className="jm-tags">
                      {categoryLabel === 'Internship' && (
                        <span>Internship</span>
                      )}

                      {categoryLabel === 'Fresher-friendly' && (
                        <span>Potential fresher role</span>
                      )}

                      {categoryLabel === 'Experienced' && (
                        <span>Experienced role</span>
                      )}

                      {age !== null && age >= 0 && age <= 7 && (
                        <span className="jm-recent-tag">
                          Recently posted
                        </span>
                      )}
                    </div>

                    <div className="jm-job-actions">
                      <button
                        type="button"
                        className="jm-expand-btn"
                        onClick={() => toggleExpanded(job)}
                      >
                        {isExpanded
                          ? 'Hide description'
                          : 'View description'}
                      </button>

                      <button
                        type="button"
                        className="jm-save-btn"
                        onClick={() => toggleSaved(job)}
                        aria-pressed={isSaved}
                      >
                        {isSaved ? '♥ Saved' : '♡ Save job'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="jm-description">
                        <h4>Job description</h4>

                        {description ? (
                          <p>{description}</p>
                        ) : (
                          <p>
                            Description not provided by the job source.
                          </p>
                        )}
                      </div>
                    )}

                    <div className="jm-job-footer">
                      <span>
                        Source: {job.source || 'Company job board'}
                      </span>

                      {job.application_url ? (
                        <a
                          href={job.application_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View original listing &amp; apply ↗
                        </a>
                      ) : (
                        <span>Application link unavailable</span>
                      )}
                    </div>

                  </article>
                )
              })}
            </section>
          )}
        </>
      )}

      {/* SOURCE INFORMATION */}
      {sourceErrors.length > 0 && (
        <section className="jm-source-warning">
          <h3>Some job sources could not be checked</h3>

          {sourceErrors.map((sourceError, index) => (
            <p key={`${index}-${sourceError}`}>
              {sourceError}
            </p>
          ))}
        </section>
      )}

      <footer className="jm-disclaimer">
        Job listings are retrieved from public company career-board feeds.
        Fresher and experience categories are estimated from job titles and
        descriptions and may not reflect the employer's actual requirements.
        Always review the original listing before applying. A retrieved listing
        is not a guarantee that the vacancy is still open.
      </footer>

    </main>
  )
}

export default JobMatching
