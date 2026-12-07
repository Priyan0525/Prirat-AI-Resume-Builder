import { useState } from 'react'
import profilePhoto from './assets/author-profile.jpg'
import { authorContact, authorProfile, isConfiguredContact } from './authorProfile'
import './AboutPage.css'

const websiteFeatures = [
  {
    title: 'Resume building',
    text: 'Resume Builder lets you fill structured sections, switch templates, edit a live preview, and download a PDF.'
  },
  {
    title: 'ATS score analysis',
    text: 'ATS Analyzer accepts a PDF resume and a job description, then scores keyword coverage, skills, sections, and content quality, with rewrite suggestions.'
  },
  {
    title: 'Job matching and search',
    text: 'Job Matching loads live listings and lets you search by role, company, and location, filter the results, and save jobs.'
  },
  {
    title: 'AI resume suggestions',
    text: 'Inside Resume Builder, AI writing can draft headlines, summaries, skills, experience, projects, and achievements. If the AI service is unavailable, the same sections are still written locally from your resume details. ATS Analyzer also returns improvement notes after a score.'
  },
  {
    title: 'Interview preparation',
    text: 'Interview Studio opens inside the app with practice topics and sample questions. Longer mock interviews are still marked as in development on that page, so this site does not treat them as finished.'
  }
]

const technologies = ['React', 'Vite', 'Python', 'FastAPI', 'SQLite', 'AI integration']

function ProfilePhoto() {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <div className="about-photo about-photo-fallback" aria-hidden="true">
        <span>PK</span>
      </div>
    )
  }

  return (
    <img
      className="about-photo"
      src={profilePhoto}
      alt="Priyan K."
      onError={() => setFailed(true)}
    />
  )
}

function ContactRow({ label, value, href }) {
  const ready = isConfiguredContact(value)
  return (
    <div className="about-contact-row">
      <span>{label}</span>
      {ready && href ? (
        <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
          {value}
        </a>
      ) : (
        <strong>{value}</strong>
      )}
    </div>
  )
}

function AboutPage() {
  const phoneHref = isConfiguredContact(authorContact.phone)
    ? `tel:${authorContact.phone.replace(/[^\d+]/g, '')}`
    : ''
  const emailHref = isConfiguredContact(authorContact.email)
    ? `mailto:${authorContact.email}`
    : ''

  return (
    <div className="about-page">
      <section className="about-card about-profile">
        <ProfilePhoto />
        <div className="about-profile-copy">
          <p className="about-kicker">About Me</p>
          <h2>{authorProfile.name}</h2>
          <p className="about-education">{authorProfile.education}</p>
          <p className="about-institution">{authorProfile.institution}</p>
          <p className="about-intro">{authorProfile.introduction}</p>
        </div>
      </section>

      <section className="about-split">
        <article className="about-card">
          <h3>Interests</h3>
          <ul className="about-chips">
            {authorProfile.interests.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        <article className="about-card">
          <h3>Skills</h3>
          <ul className="about-chips">
            {authorProfile.skills.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </section>

      <section className="about-card">
        <p className="about-kicker">About This Website</p>
        <h3>AI ATS Resume Builder</h3>
        <p className="about-lead">
          This website is a career workspace for job seekers. It helps you build a resume,
          check how it lines up with a job description, search openings, and practice interview questions
          from one sidebar.
        </p>
        <div className="about-features">
          {websiteFeatures.map((feature) => (
            <article key={feature.title}>
              <h4>{feature.title}</h4>
              <p>{feature.text}</p>
            </article>
          ))}
        </div>
        <div className="about-tech">
          <span>Built with</span>
          <ul>
            {technologies.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="about-card">
        <p className="about-kicker">Contact Me</p>
        <h3>Get in touch</h3>
        <div className="about-contacts">
          <ContactRow label="Phone" value={authorContact.phone} href={phoneHref} />
          <ContactRow label="Email" value={authorContact.email} href={emailHref} />
          <ContactRow label="LinkedIn" value={authorContact.linkedin} href={authorContact.linkedin} />
          <ContactRow label="GitHub" value={authorContact.github} href={authorContact.github} />
        </div>
      </section>
    </div>
  )
}

export default AboutPage
