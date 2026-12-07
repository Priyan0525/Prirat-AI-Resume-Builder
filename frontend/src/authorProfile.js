// Edit contact details here. Leave a value as written until you have the real one.
// Profile photo: replace frontend/src/assets/author-profile.jpg (keep this file name).

export const authorProfile = {
  name: 'Priyan K.',
  education: 'Integrated M.Tech in Artificial Intelligence',
  institution: 'SRM Institute of Science and Technology, Kattankulathur, Chennai.',
  interests: [
    'Artificial Intelligence',
    'Machine Learning',
    'Software Development',
    'Python',
    'Web Development',
    'Computer Vision'
  ],
  skills: [
    'Python',
    'Java',
    'SQL',
    'HTML',
    'CSS',
    'React',
    'FastAPI',
    'Machine Learning',
    'DBMS'
  ],
  introduction:
    'I am pursuing an Integrated M.Tech in Artificial Intelligence at SRM Institute of Science and Technology, Kattankulathur, Chennai. I am interested in artificial intelligence, machine learning, software development, Python, web development, and computer vision, and I like building practical tools that help people present their skills clearly.'
}

export const authorContact = {
  phone: '9787692031',
  email: 'priyanjeevan5645@gmail.com',
  linkedin: 'https://linkedin.com/in/priyan-k-407781294',
  github: 'https://github.com/Priyan0525'
}

export function isConfiguredContact(value) {
  return Boolean(value) && !String(value).startsWith('[I WILL ADD')
}
