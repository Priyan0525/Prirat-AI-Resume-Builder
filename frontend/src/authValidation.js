const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/

const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'iloveyou',
  'admin123',
  'welcome1',
  'letmein123',
  'abc12345',
  '11111111',
  '00000000',
])

export function registrationError(name, email, password) {
  const normalizedName = name.trim().replace(/\s+/g, ' ')
  const normalizedEmail = email.trim().toLowerCase()

  if (normalizedName.length < 2) {
    return 'Please enter a valid name.'
  }
  if (!EMAIL_RE.test(normalizedEmail)) {
    return 'Please enter a valid email address.'
  }

  const problems = []
  if (password.length < 8) problems.push('at least 8 characters')
  if (!/[A-Za-z]/.test(password)) problems.push('at least one letter')
  if (!/\d/.test(password)) problems.push('at least one number')

  const lowered = password.toLowerCase()
  if (COMMON_PASSWORDS.has(lowered)) {
    problems.push('not be a commonly used password')
  }

  const emailName = normalizedEmail.split('@')[0]
  if (emailName.length >= 4 && lowered.includes(emailName)) {
    problems.push('not contain your email name')
  }

  return problems.length
    ? `Password must contain ${problems.join(', ')}.`
    : ''
}
