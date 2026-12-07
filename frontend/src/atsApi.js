export const ATS_API_URL = '/api/upload-resume'
export const ATS_REQUEST_TIMEOUT_MS = 55_000

function parseErrorDetail(detail) {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg || JSON.stringify(item)).join(' ')
  }
  return ''
}

export async function uploadResumeForAnalysis(
  file,
  jobDescription,
  jobTitle,
  { fetchImpl = fetch, timeoutMs = ATS_REQUEST_TIMEOUT_MS } = {}
) {
  const formData = new FormData()
  formData.append('file', file)
  formData.append(
    'job_description',
    jobTitle.trim()
      ? `Job Title: ${jobTitle.trim()}\n\n${jobDescription.trim()}`
      : jobDescription.trim()
  )

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    let response
    try {
      response = await fetchImpl(ATS_API_URL, {
        method: 'POST',
        body: formData,
        signal: controller.signal
      })
    } catch (error) {
      if (controller.signal.aborted || error.name === 'AbortError') {
        throw new Error('Resume analysis timed out. Please try again.')
      }
      throw new Error('Could not connect to the resume analysis service. Please try again.')
    }

    let data
    try {
      data = await response.json()
    } catch {
      if (!response.ok) {
        throw new Error(`Resume analysis failed (HTTP ${response.status}).`)
      }
      throw new Error('The resume analysis service returned an invalid response.')
    }

    if (!response.ok) {
      throw new Error(
        parseErrorDetail(data?.detail) ||
          `Resume analysis failed (HTTP ${response.status}).`
      )
    }

    if (!data || typeof data.analysis !== 'object' || data.analysis === null) {
      throw new Error('Analysis data was not returned by the server.')
    }

    return data
  } catch (error) {
    if (controller.signal.aborted || error.name === 'AbortError') {
      throw new Error('Resume analysis timed out. Please try again.')
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}
