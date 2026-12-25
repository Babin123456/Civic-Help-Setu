import { useState } from 'react';
import SearchBox from '../components/SearchBox';
import { 
  BookOpen, 
  Shield, 
  HelpCircle, 
  Users, 
  CheckCircle2, 
  ArrowRight, 
  Sparkles, 
  ShieldAlert, 
  Compass, 
  Pause, 
  Play,
  PhoneCall,
  Wifi,
  WifiOff,
  Mic
} from 'lucide-react';
import { Link } from 'react-router-dom';
import QuickActionPanel from '../components/QuickActionPanel';
import DisasterReliefHubModal from '../components/emergency/DisasterReliefHubModal';
import EmergencyHelplineModal from '../components/emergency/EmergencyHelplineModal';
import OfflineCacheStatusModal from '../components/common/OfflineCacheStatusModal';
import MultilingualVoiceNavigationModal from '../components/navigation/MultilingualVoiceNavigationModal';
import LifeEventNavigatorModal from '../components/journey/LifeEventNavigatorModal';
import { useAccessibleTypewriter } from '../hooks/useAccessibleTypewriter';
import { useNetwork } from '../context/NetworkContext';
import { SUPPORTED_VOICE_LANGUAGES } from '../services/multilingualVoiceNavigationService';
import './Home.css';
import HomeCategoryCard from '../components/HomeCategoryCard';
import { HOME_CATEGORY_GUIDANCE } from '../data/homeCategoryGuidance';

const HOME_ACTIONS = [
  { id: 'find-service', label: 'Service guides', hint: 'Find clear steps and official links.', to: '/services' },
  { id: 'check-eligibility', label: 'Check eligibility', hint: 'Explore services that may fit your situation.', to: '/eligibility' },
  { id: 'locate-office', label: 'Nearby offices', hint: 'Find a service office near you.', to: '/nearby' },
  { id: 'track-application', label: 'Track an application', hint: 'Review your saved application journey.', to: '/track' },
  { id: 'pension-workspace', label: 'Pension family and payment workspace', hint: 'Prepare dependency, nominee and payment records.', to: '/pension-life-certificate' },
  { id: 'civic-assistant', label: 'AI assistant', hint: 'Ask a question in everyday language.', to: '/assistant' },
];

const Home = () => {
  const typingWords = [
    'Government Services.',
    'Passport Applications.',
    'Birth Certificates.',
    'Public Systems.'
  ];

  const {
    text: typedText,
    isPaused,
    prefersReduced,
    togglePause
  } = useAccessibleTypewriter(typingWords, {
    staticFallback: 'Public Systems.'
  });

  const [isReliefModalOpen, setIsReliefModalOpen] = useState(false);
  const [isLifeEventModalOpen, setIsLifeEventModalOpen] = useState(false);
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState(false);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const { isOnline } = useNetwork();

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <div className="bg-grid-dark"></div>
      <div className="glow-blob" style={{ width: '800px', height: '800px', top: '-20%', right: '-10%', background: 'var(--accent-main)' }}></div>
      <div className="glow-blob" style={{ width: '600px', height: '600px', bottom: '10%', left: '-10%', background: 'var(--grad-end)' }}></div>

      {/* Hero Section */}
      <section className="section home-hero-section" style={{ paddingTop: 'clamp(5rem, 8vw, 8rem)', paddingBottom: 'clamp(4rem, 6vw, 6rem)' }}>
        <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', maxWidth: '900px', padding: '0 1rem' }}>
          
          {/* Badge */}
          <div 
            className="animate-fade-in" 
            style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '0.5rem', 
              padding: '0.4rem 1.25rem', 
              background: 'var(--glass-bg)', 
              borderRadius: '99px', 
              border: '1px solid var(--border-main)', 
              marginBottom: '1.5rem', 
              fontSize: 'clamp(0.8rem, 2vw, 0.9rem)', 
              fontWeight: '500' 
            }}
          >
            <Sparkles size={16} color="var(--accent-main)" />
            <span>The New Standard for Civic Assistance</span>
          </div>
          
          {/* Main Accessible Hero Heading */}
          <h1 
            className="animate-fade-in delay-100 home-hero-title" 
            style={{ 
              fontSize: 'clamp(2.25rem, 5.5vw, 4.25rem)', 
              lineHeight: '1.15', 
              fontWeight: '800', 
              marginBottom: '1.25rem',
              letterSpacing: '-0.02em',
              maxWidth: '850px'
            }}
          >
            Simplify Complex <br/>
            <span 
              className="text-gradient" 
              style={{ 
                minHeight: '1.2em', 
                display: 'inline-block',
                position: 'relative'
              }}
              aria-live="polite"
              aria-atomic="true"
            >
              {typedText}
              {!prefersReduced && (
                <span className="typing-cursor" aria-hidden="true"></span>
              )}
            </span>
          </h1>

          {/* Pause / Resume control for animation (shown when animation is supported) */}
          {!prefersReduced && (
            <div style={{ marginBottom: '1.5rem' }}>
              <button
                type="button"
                onClick={togglePause}
                className="btn-pause-animation"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.75rem',
                  padding: '0.25rem 0.75rem',
                  borderRadius: '99px',
                  background: 'var(--glass-bg)',
                  border: '1px solid var(--border-light)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer'
                }}
                aria-label={isPaused ? 'Resume hero text animation' : 'Pause hero text animation'}
                title={isPaused ? 'Resume animation' : 'Pause animation'}
              >
                {isPaused ? <Play size={12} /> : <Pause size={12} />}
                <span>{isPaused ? 'Resume Animation' : 'Pause Animation'}</span>
              </button>
            </div>
          )}
          
          {/* Hero Subtitle */}
          <p 
            className="animate-fade-in delay-200 home-hero-subtitle" 
            style={{ 
              fontSize: 'clamp(1rem, 2.5vw, 1.25rem)', 
              color: 'var(--text-secondary)', 
              marginBottom: '2.5rem', 
              maxWidth: '680px', 
              lineHeight: '1.6' 
            }}
          >
            Civic Help Setu turns civic processes into clear, actionable steps and links you to official sources. No jargon, just answers. The platform is an independent guidance resource; applications and decisions are handled by the relevant authorities.
          </p>

          <div className="home-emergency-slot">
            <button
              type="button"
              onClick={() => setIsEmergencyModalOpen(true)}
              className="home-emergency-action"
            >
              <PhoneCall size={19} aria-hidden="true" />
              <span>Emergency help — view helplines</span>
            </button>
          </div>
          
          {/* Primary Search Interaction */}
          <div 
            className="animate-fade-in delay-300" 
            style={{ 
              width: '100%', 
              maxWidth: '680px', 
              marginBottom: '2.5rem' 
            }}
          >
            <SearchBox size="large" placeholder="What do you need help with? (e.g. Lost Aadhaar card)" />
          </div>

          <p className="home-independence-note">
            Civic Help Setu is an independent civic assistance platform. We link to official government portals; we do not submit applications for you.
          </p>

          <section className="home-journey-intro" aria-labelledby="home-journey-title">
            <div className="home-journey-intro__eyebrow">A simple way to get started</div>
            <h2 id="home-journey-title">Find the right civic service with confidence</h2>
            <p>Choose a service, check who can apply and what documents may be needed, then continue to the relevant official portal for the current instructions.</p>
            <p className="home-journey-intro__boundary">Civic Help Setu provides guidance and links. The relevant authority—not this website—handles applications, decisions and service delivery.</p>
            <ol className="home-journey-intro__steps" aria-label="The three steps to use Civic Help Setu">
              <li><span className="home-journey-intro__number" aria-hidden="true">1</span><span><strong>Choose a service</strong><small>Search or browse the directory to find a guide for your need.</small></span></li>
              <li><span className="home-journey-intro__number" aria-hidden="true">2</span><span><strong>Review the requirements</strong><small>Read the eligibility information, documents and preparation steps.</small></span></li>
              <li><span className="home-journey-intro__number" aria-hidden="true">3</span><span><strong>Continue to the official portal</strong><small>Use the official link and follow the authority's latest instructions.</small></span></li>
            </ol>
            <Link className="home-journey-intro__link" to="/services">Browse service guides <ArrowRight size={17} aria-hidden="true" /></Link>
          </section>

          {/* Action CTAs */}
          <div 
            className="animate-fade-in delay-300" 
            style={{ 
              display: 'flex', 
              gap: '0.75rem', 
              flexWrap: 'wrap', 
              justifyContent: 'center',
              width: '100%',
              maxWidth: '750px'
            }}
          >
            <Link to="/services" className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontSize: '0.95rem' }}>
              Explore All Guides
            </Link>
            <button
              type="button"
              onClick={() => setIsLifeEventModalOpen(true)}
              className="btn btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                borderColor: 'var(--accent-main)',
                color: 'var(--accent-main)',
                padding: '0.75rem 1.25rem',
                fontSize: '0.95rem'
              }}
            >
              <Compass size={16} color="var(--accent-main)" />
              <span>Life-Event Navigator</span>
            </button>
            <Link to="/assistant" className="btn btn-secondary" style={{ padding: '0.75rem 1.25rem', fontSize: '0.95rem' }}>
              Try AI Assistant
            </Link>
            <button
              type="button"
              onClick={() => setIsReliefModalOpen(true)}
              className="btn btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                borderColor: '#dc2626',
                color: '#dc2626',
                padding: '0.75rem 1.25rem',
                fontSize: '0.95rem'
              }}
            >
              <ShieldAlert size={16} color="#dc2626" />
              <span>Offline Relief Camps &amp; SOS</span>
            </button>
          </div>
        </div>
      </section>

      <QuickActionPanel title="Choose what you need" actions={HOME_ACTIONS} />

      <section className="home-support-section" aria-label="Offline and voice access">
        <div className="container home-support-grid">
          <article className="home-support-card">
            <div className="home-support-heading">
              {isOnline ? <Wifi size={22} aria-hidden="true" /> : <WifiOff size={22} aria-hidden="true" />}
              <h2>Offline access</h2>
            </div>
            <p className="home-network-state" role="status">
              {isOnline
                ? 'You are online. Save or refresh your saved guides before you lose connectivity.'
                : 'You are offline. Only guides saved on this device are available without a connection.'}
            </p>
            <button type="button" className="home-support-button" onClick={() => setIsOfflineModalOpen(true)}>
              View saved offline guides
            </button>
          </article>

          <article className="home-support-card">
            <div className="home-support-heading">
              <Mic size={22} aria-hidden="true" />
              <h2>Voice navigation</h2>
            </div>
            <p>Speak a service need to search guides and hear key service details. You can always type or use the links above instead.</p>
            <ul className="home-language-list" aria-label="Supported voice languages">
              {SUPPORTED_VOICE_LANGUAGES.map((language) => <li key={language.code}>{language.label}</li>)}
            </ul>
            <button type="button" className="home-support-button" onClick={() => setIsVoiceModalOpen(true)}>
              Choose voice navigation
            </button>
            <p className="home-voice-permission-note">Opening voice navigation does not request microphone access. You choose whether to start listening inside it.</p>
          </article>
        </div>
        <p className="container home-privacy-note">
          Offline guide copies are saved in this browser on this device. Voice speech-to-text uses your browser’s speech service; details appear before you choose to allow microphone access. <Link to="/privacy">Read our privacy information</Link>.
        </p>
      </section>

      {/* Trust Bar */}
      <section className="section section-bg" style={{ padding: '4rem 0' }}>
        <div className="container grid-4">
          <div className="animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ padding: '0.75rem', background: 'var(--glass-bg)', borderRadius: '0.75rem', border: '1px solid var(--border-light)' }}><Shield size={24} color="var(--accent-main)" /></div>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.25rem' }}>Official links</h3>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Links to government portals where available.</p>
            </div>
          </div>
          <div className="animate-fade-in delay-100" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ padding: '0.75rem', background: 'var(--glass-bg)', borderRadius: '0.75rem', border: '1px solid var(--border-light)' }}><CheckCircle2 size={24} color="var(--accent-main)" /></div>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.25rem' }}>Clear Steps</h3>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>No confusing legal jargon.</p>
            </div>
          </div>
          <div className="animate-fade-in delay-200" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ padding: '0.75rem', background: 'var(--glass-bg)', borderRadius: '0.75rem', border: '1px solid var(--border-light)' }}><BookOpen size={24} color="var(--accent-main)" /></div>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.25rem' }}>Checklists</h3>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Know exactly what to bring.</p>
            </div>
          </div>
          <div className="animate-fade-in delay-300" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ padding: '0.75rem', background: 'var(--glass-bg)', borderRadius: '0.75rem', border: '1px solid var(--border-light)' }}><Users size={24} color="var(--accent-main)" /></div>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.25rem' }}>Community</h3>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Free and open-source.</p>
            </div>
          </div>
        </div>
      </section>

      {/* How it Works */}
      <section className="section">
        <div className="container">
          <div className="animate-fade-in" style={{ textAlign: 'center', marginBottom: '4rem', maxWidth: '800px', margin: '0 auto 4rem' }}>
            <h2 style={{ fontSize: '2.5rem', fontWeight: '800', marginBottom: '1rem' }}>How Civic Help Setu Works</h2>
            <p style={{ fontSize: '1.25rem', color: 'var(--text-secondary)' }}>Choose a service, review its eligibility and document guidance, then use the official portal to take the next step.</p>
          </div>
          <div className="grid-3">
            <div className="card animate-fade-in delay-100">
              <div style={{ width: '3.5rem', height: '3.5rem', borderRadius: '1rem', background: 'var(--glass-bg)', border: '1px solid var(--border-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem' }}>
                <HelpCircle size={28} color="var(--accent-main)" />
              </div>
              <h3 style={{ fontSize: '1.5rem', fontWeight: '700', marginBottom: '1rem' }}>1. Choose a service</h3>
              <p style={{ color: 'var(--text-secondary)' }}>Search for a service or browse the directory by category. If you are unsure where to begin, the assistant can help you explore relevant guides.</p>
            </div>
            <div className="card animate-fade-in delay-200">
              <div style={{ width: '3.5rem', height: '3.5rem', borderRadius: '1rem', background: 'var(--glass-bg)', border: '1px solid var(--border-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem' }}>
                <BookOpen size={28} color="#c084fc" />
              </div>
              <h3 style={{ fontSize: '1.5rem', fontWeight: '700', marginBottom: '1rem' }}>2. Review eligibility and documents</h3>
              <p style={{ color: 'var(--text-secondary)' }}>Check the guide for eligibility information, documents to prepare, useful steps and source links. Requirements can vary by authority and may change.</p>
            </div>
            <div className="card animate-fade-in delay-300">
              <div style={{ width: '3.5rem', height: '3.5rem', borderRadius: '1rem', background: 'var(--glass-bg)', border: '1px solid var(--border-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem' }}>
                <Shield size={28} color="#f472b6" />
              </div>
              <h3 style={{ fontSize: '1.5rem', fontWeight: '700', marginBottom: '1rem' }}>3. Continue to the official portal</h3>
              <p style={{ color: 'var(--text-secondary)' }}>When you are ready, open the relevant official portal and follow its latest instructions. Applications and decisions are handled by the responsible authority.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Category Grid */}
      <section className="section section-bg">
        <div className="container">
          <div className="flex-between animate-fade-in" style={{ marginBottom: '3rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '2.5rem', fontWeight: '800', marginBottom: '0.5rem' }}>Explore by Category</h2>
              <p style={{ fontSize: '1.125rem', color: 'var(--text-secondary)' }}>Browse our comprehensive directory of civic guides.</p>
            </div>
            <Link to="/services" className="btn btn-secondary">View Directory <ArrowRight size={20} /></Link>
          </div>
          <div className="grid-4" aria-label="Civic service categories">
            {HOME_CATEGORY_GUIDANCE.map((category) => (
              <HomeCategoryCard key={category.id} category={category} />
            ))}
          </div>
        </div>
      </section>

      {/* About Civic Help Setu: frequently asked questions */}
      <section className="section home-faq-section" aria-labelledby="about-faq-title">
        <div className="container home-faq-container" style={{ maxWidth: '1040px' }}>
          <div className="home-faq-heading">
            <div className="home-faq-heading__icon" aria-hidden="true"><HelpCircle size={25} /></div>
            <p className="home-faq-eyebrow">A little clarity goes a long way</p>
            <h2 id="about-faq-title">Frequently asked questions</h2>
            <p>Quick, straightforward answers about Civic Help Setu, your privacy and using public-service guides with confidence.</p>
            <div className="home-faq-meta" aria-label="Frequently asked questions about the platform">
              <span><Shield size={14} aria-hidden="true" /> Independent civic guidance</span>
              <span><CheckCircle2 size={14} aria-hidden="true" /> Clear and practical answers</span>
            </div>
          </div>
          <div className="home-faq-list">
            {[
              { question: 'Is Civic Help Setu a government website?', answer: 'No. Civic Help Setu is an independent civic-tech information platform and is not affiliated with or endorsed by a government department.' },
              { question: 'Can this platform approve an application or benefit?', answer: 'No. It provides preparation guidance, checklists and links. Applications, eligibility decisions and payments remain with the responsible authority.' },
              { question: 'Where should I verify current requirements?', answer: 'Use the official department, regulator or authorised service portal linked from the relevant guide. Confirm deadlines, fees and document rules before acting.' },
              { question: 'Does the platform need my passwords or OTPs?', answer: 'No. Never share passwords, OTPs, Aadhaar credentials, bank login details or complete identity documents in a guide, feedback form or chat.' },
              { question: 'How can I report an outdated or confusing guide?', answer: 'Use the feedback link in the site footer or open the structured feedback workspace. Include the guide title and issue, not sensitive personal data.' },
              { question: 'Can I use the guides on a phone or with assistive technology?', answer: 'The platform aims to support responsive layouts, keyboard navigation and accessible labels. Report any barrier through the feedback workspace.' },
              { question: 'Are all service details guaranteed to be current?', answer: 'No. Government rules, fees, forms and timelines can change. Check the linked official source and its publication date before taking action.' },
              { question: 'Does Civic Help Setu collect application fees?', answer: 'No. Payments, where applicable, must be made only through the official department or authorised service channel.' },
              { question: 'Can I upload private documents to ask for help?', answer: 'Avoid uploading identity documents, bank statements, passwords, OTPs or sensitive records. Use general descriptions when asking for guidance.' },
              { question: 'What should I do if a link does not work?', answer: 'Use the department name in the guide to locate its official website independently, and send feedback so maintainers can review the link.' },
              { question: 'Does a checklist mean my application is complete?', answer: 'No. A checklist is a preparation aid only. The receiving authority decides whether the application and supporting evidence are complete.' },
              { question: 'Can I request help without enabling location?', answer: 'Yes. Nearby-centre guidance supports manual locality searches. Precise location access is optional and should be requested only with your consent.' },
              { question: 'Can I use the platform in place of an official helpline?', answer: 'No. For urgent, emergency or time-critical matters, contact the responsible public authority or emergency service directly.' },
              { question: 'What if I find conflicting instructions?', answer: 'Check the publication date and jurisdiction of each source. Ask the department for written clarification when the difference affects your application.' },
              { question: 'Can I save a checklist for later?', answer: 'Some workspaces provide local preparation or saved-item features. Check the information shown by the individual tool and avoid storing sensitive identifiers.' },
              { question: 'Does feedback guarantee a correction?', answer: 'No. Feedback is reviewed by maintainers and may be prioritised based on evidence, clarity and available project capacity.' },
              { question: 'Who makes the final decision on a public benefit?', answer: 'The government department or authorised institution responsible for the scheme makes the official decision, not this information platform.' },
              { question: 'Does the platform provide legal advice?', answer: 'No. Guides explain public information and possible preparation steps. For legal advice about an individual matter, contact a qualified professional or recognised legal aid service.' },
              { question: 'Can I ask a department to correct my record here?', answer: 'No. Record corrections must be requested through the official authority. The platform can help you find preparation guidance and relevant official links.' },
              { question: 'What should I do before visiting an office?', answer: 'Check the office address, opening hours, appointment requirements, accessibility arrangements and current document list using official information.' },
              { question: 'Are nearby-centre results official endorsements?', answer: 'No. Directory results are discovery information only. Confirm that a centre provides the service you need before travelling or sharing documents.' },
              { question: 'How can I help improve the project?', answer: 'You can report confusing guidance, broken links or accessibility barriers through the feedback link and contribute through the open-source project.' },
              { question: 'Can Civic Help Setu contact an office on my behalf?', answer: 'No. The platform provides information and preparation tools. Visitors must contact the responsible office through its published official channels.' },
              { question: 'Should I pay an agent who promises approval?', answer: 'Be cautious of unofficial guarantees. Use only fees and payment channels published by the responsible department or authorised service provider.' },
              { question: 'What if I need an accessible way to complete a process?', answer: 'Check the relevant guide for accessibility information and contact the responsible office to confirm available accommodations before visiting.' },
              { question: 'Does a saved checklist contain official records?', answer: 'No. A saved checklist is a personal preparation aid and should not be treated as a receipt, certificate, application acknowledgement or government record.' },
              { question: 'Can the platform explain every local rule?', answer: 'Coverage varies by service and jurisdiction. Use the official local authority source for local forms, fees, deadlines and exceptions.' },
              { question: 'What information should I include in feedback?', answer: 'Include the page title, the step that needs attention and a public source link if available. Leave out personal identifiers and confidential documents.' },
              { question: 'How are eligibility results calculated?', answer: 'The eligibility tools compare the answers entered with available guidance. They are indicative and do not replace official scrutiny or a written decision.' },
              { question: 'Can the platform guarantee a service deadline?', answer: 'No. Timelines depend on the responsible department, local rules, workload and the completeness of the application.' },
              { question: 'Is the content a substitute for a department notification?', answer: 'No. The official notification and instructions published by the responsible authority take precedence over this guide.' },
              { question: 'Can I use this website for another state or district?', answer: 'Some services have jurisdiction-specific requirements. Confirm that the guide applies to the state, district and authority handling your request.' },
              { question: 'Will the platform send me a government approval message?', answer: 'No. Official acknowledgements and decisions are issued by the responsible department through its own channels.' },
              { question: 'Does this site store my official application?', answer: 'No. This FAQ does not create or store a government application. Use the relevant official portal for submission and acknowledgement.' },
              { question: 'Can I rely on old screenshots or forwarded messages?', answer: 'No. Verify deadlines, eligibility and fees against the current official source before acting.' },
              { question: 'Is the FAQ itself a government notification?', answer: 'No. These answers describe the platform and its limits; they do not create legal rules or official policy.' },
              { question: 'Does the platform guarantee a response time?', answer: 'No. Response times depend on the official department or the project maintainers receiving feedback.' },
              { question: 'Can I use the FAQ to challenge a decision?', answer: 'No. Follow the official review or appeal process described by the authority that issued the decision.' },
              { question: 'Does using a guide replace checking the official portal?', answer: 'No. Recheck the official portal before every submission because forms, fees and procedures can change.' },
            ].map((item) => (
              <details key={item.question} className="home-faq-item" style={{ background: 'var(--bg-surface, var(--bg-main))' }}>
                <summary className="home-faq-item__question">{item.question}</summary>
                <p className="home-faq-item__answer">{item.answer}</p>
              </details>
            ))}
          </div>
          <p className="home-faq-disclaimer"><Shield size={15} aria-hidden="true" /> Information is general guidance. Always follow the latest instructions published by the responsible authority.</p>
        </div>
      </section>

      {/* Emergency & Life Navigator Modals */}
      {isReliefModalOpen && (
        <DisasterReliefHubModal isOpen={isReliefModalOpen} onClose={() => setIsReliefModalOpen(false)} />
      )}
      {isEmergencyModalOpen && (
        <EmergencyHelplineModal isOpen={isEmergencyModalOpen} onClose={() => setIsEmergencyModalOpen(false)} />
      )}
      {isOfflineModalOpen && (
        <OfflineCacheStatusModal isOpen={isOfflineModalOpen} onClose={() => setIsOfflineModalOpen(false)} />
      )}
      {isVoiceModalOpen && (
        <MultilingualVoiceNavigationModal isOpen={isVoiceModalOpen} onClose={() => setIsVoiceModalOpen(false)} />
      )}
      {isLifeEventModalOpen && (
        <LifeEventNavigatorModal isOpen={isLifeEventModalOpen} onClose={() => setIsLifeEventModalOpen(false)} />
      )}
    </div>
  );
};

export default Home;