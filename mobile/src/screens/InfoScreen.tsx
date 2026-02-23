import { useState, useEffect, useRef } from 'react'
import {
  ChevronDown,
  Check,
  Heart,
  Shield,
  Infinity,
  X,
  Instagram,
  Sparkles,
  Camera,
  Upload,
  Share2
} from 'lucide-react'
import { useDynamicContext } from '@dynamic-labs/sdk-react-core'
import type { Screen } from '../types'
import { API_CONFIG } from '../config/constants'
import DesktopQRModal from '../components/DesktopQRModal'

interface InfoScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, any>) => void
  isAuthenticated?: boolean
}

// FAQ Data
const faqs = [
  // Core Definitions
  {
    question: "What is a MemryBox?",
    answer: "Any physical object transformed into a digital memory capsule. Add photos, videos, voice messages, and notes - then unlock by scanning the object."
  },
  {
    question: "What are Personal, Gallery, and Collaborative MemryBoxes?",
    answer: "Personal 🔒 - Private, no sharing. For your own reflection and storytelling.\n\nGallery 🌐 - Photo slideshows with your voice narration. Invite people to view by scanning.\n\nCollaborative 🤝 - Invite others to scan and add their own memories together.\n\nSwitch types anytime without losing data."
  },
  {
    question: "What makes a good MemryBox?",
    answer: "Unique, meaningful objects work best — handmade gifts, heirlooms, travel keepsakes, or special photos. Avoid generic items like plain mugs or soda cans."
  },
  // How It Works
  {
    question: "How does object recognition work?",
    answer: "Take 5 photos of your object from different angles. Our AI learns to recognize it. Later, when you or others scan it, we match the camera view to unlock."
  },
  {
    question: "What can I add to my MemryBox?",
    answer: "Personal & Collaborative: Photos, videos, voice messages, and text notes.\n\nGallery: Photos only, with your own voice narration.\n\nEach MemryBox includes 3GB storage."
  },
  {
    question: "Who can see my Memories?",
    answer: "Personal: Only you.\n\nGallery & Collaborative: Only people you invite. They must scan the object to unlock and view.\n\nAll memories are encrypted."
  },
  {
    question: "How does unlocking work?",
    answer: "Scanning the object gives 24 hours of access. After that, scan again for another 24-hour window. Applies to all MemryBox types."
  },
  {
    question: "How much does it cost?",
    answer: "$29 per MemryBox — one-time payment, no subscriptions. Includes 3GB storage for photos, videos, and voice messages. Perfect for meaningful gifts."
  },
  {
    question: "What if my object gets lost?",
    answer: "Memories are safely stored in the cloud, not on the physical object. For Gallery/Collaborative boxes, invited people can still scan to access."
  },
  {
    question: "How long are Memories stored?",
    answer: "Forever. Securely stored in the cloud with redundant backups."
  }
]

// What's included in each MemryBox
const includedFeatures = [
  "One-time $29 payment",
  "3GB of photos, videos & voice",
  "Encrypted & secure storage",
  "Beautiful gift reveal experience",
  "Permanent, forever access",
]

// "What if..." scenarios - direct and vivid with background images
const whatIfScenarios = [
  {
    scenario: "...Grandma's necklace could play her voice saying 'I love you'?",
    emojis: '💎 🎙️',
    gradient: 'from-amber-100 to-orange-50',
    image: 'https://images.unsplash.com/photo-1766366622533-7f12737f6af8?w=800&q=80'
  },
  {
    scenario: "...a wedding ring could hold your vows, forever?",
    emojis: '💍 💝',
    gradient: 'from-rose-100 to-pink-50',
    image: 'https://images.unsplash.com/photo-1544773088-d142e38f5793?w=800&q=80'
  },
  {
    scenario: "...a memorial bracelet could let you hear their voice again?",
    emojis: '🕊️ 💫',
    gradient: 'from-sky-100 to-blue-50',
    image: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=600&q=80'
  },
  {
    scenario: "...a birthday gift could hold a video message from you?",
    emojis: '🎁 💝',
    gradient: 'from-yellow-100 to-amber-50',
    image: 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?w=600&q=80'
  },
  {
    scenario: "...your wedding vows could live inside your ring?",
    emojis: '💍 💌',
    gradient: 'from-violet-100 to-purple-50',
    image: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=600&q=80'
  },
  {
    scenario: "...a holiday ornament held last year's caroling?",
    emojis: '🎄 🎤',
    gradient: 'from-emerald-100 to-green-50',
    image: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=600&q=80'
  }
]

// Social proof quotes
const testimonials = [
  {
    quote: "My mom keeps scanning the bracelet I made her. She says it's like having a little piece of our family trips with her everywhere.",
    author: "Sarah M."
  },
  {
    quote: "When I receive a MemryBox, I feel cared for, loved, and warm. I know that the memories inside are special to me.",
    author: "Taelyn H."
  },
  {
    quote: "I attached our wedding photos and our song to my husband's watch. He scans it every anniversary.",
    author: "Emily R."
  }
]

// Changelog data
const changelog = [
  {
    version: "1.1.0",
    date: "January 16, 2026",
    title: "MemryBox Types & Gallery Enhancements",
    highlights: [
      "Flexible MemryBox Types - Switch between Personal, Gallery, and Collaborative modes anytime",
      "Gallery Cinema Studio - Completely redesigned Gallery creation with professional slideshow aesthetic",
      "Smart Notifications - Get notified when someone changes a shared MemryBox's type",
      "Forgotten MemryBoxes - See boxes you haven't scanned in a while and remove them from your list",
      "Visibility Badges - Instantly see if a MemryBox is Personal 🔒, Gallery 🌐, or Collaborative 🤝",
      "Newsletter Signup - Stay updated on new features and improvements",
      "PWA Support - Install MemryBox as an app on your device",
      "Email Debouncing - Reduced notification noise with smart 24-hour batching"
    ],
    notes: "Major update focused on flexibility! You can now switch MemryBox types without losing data. Gallery mode has been completely redesigned with a Cinema Production Studio theme for creating beautiful photo slideshows."
  },
  {
    version: "1.0.0",
    date: "January 2026",
    title: "Public Launch",
    highlights: [
      "Bulk Upload - Select and upload up to 10 photos/videos at once with optional naming",
      "Improved Media Viewer - Tap outside media to close, better mobile experience",
      "Crypto Gifts - Send ETH as claimable gifts attached to MemryBoxes",
      "Voice Notes - Attach voice messages to any photo or video",
      "Sharing & Collaboration - Invite others via email with owner/editor/viewer roles",
      "Object Recognition - AI-powered scanning to unlock memories by scanning physical objects",
      "Tag Organization - Add emoji tags to organize your MemryBoxes",
      "Real-time Progress - See upload progress with detailed status tracking"
    ],
    notes: "Welcome to MemryBox! We're excited to launch publicly. Thank you for being an early adopter!"
  }
]

export default function InfoScreen({ onNavigate, isAuthenticated = false }: InfoScreenProps) {
  const { setShowAuthFlow } = useDynamicContext()

  // Always use violet theme on InfoScreen (landing page)
  const isGiverMode = true

  const [expandedFaq, setExpandedFaq] = useState<number | null>(null)
  const [activeSection, setActiveSection] = useState<string>('how-it-works')
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | 'cookies' | null>(null)
  const [showChangelog, setShowChangelog] = useState(false)
  const [visibleSections, setVisibleSections] = useState<Set<string>>(new Set())
  const sectionRefs = useRef<Map<string, HTMLElement>>(new Map())
  const [showToast, setShowToast] = useState(false)
  const [toastMessage, setToastMessage] = useState('')
  const [toastType, setToastType] = useState<'success' | 'error'>('success')
  const [showQRModal, setShowQRModal] = useState(false)
  const [isDesktop, setIsDesktop] = useState(false)

  // Detect desktop viewport
  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // Show toast notification
  const showToastNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMessage(message)
    setToastType(type)
    setShowToast(true)
    // Success messages persist, errors auto-dismiss
    if (type === 'error') {
      setTimeout(() => setShowToast(false), 4000)
    }
  }

  // Handle CTA click - on desktop show QR modal, on mobile trigger auth/navigate
  const handleCtaClick = (screen: Screen, params?: Record<string, any>) => {
    if (isDesktop) {
      setShowQRModal(true)
      return
    }
    if (isAuthenticated) {
      onNavigate(screen, params)
    } else {
      // Store intended destination and trigger Dynamic login modal directly
      onNavigate(screen, params) // This stores the postAuthRedirect in App.tsx
      setShowAuthFlow(true)
    }
  }

  // Scroll to top when InfoScreen mounts
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // Handle hash routes for legal modals
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash
      if (hash === '#/privacy') {
        setLegalModal('privacy')
      } else if (hash === '#/terms') {
        setLegalModal('terms')
      } else if (hash === '#/cookies') {
        setLegalModal('cookies')
      }
    }

    // Check hash on mount
    handleHashChange()

    // Listen for hash changes
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  // Fade-in animation on scroll
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisibleSections((prev) => new Set([...prev, entry.target.id]))
          }
        })
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    )

    sectionRefs.current.forEach((element) => {
      observer.observe(element)
    })

    return () => observer.disconnect()
  }, [])


  // Scroll-based nav highlight
  useEffect(() => {
    const sectionIds = ['how-it-works', 'ideas', 'pricing', 'faq']

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id)
          }
        })
      },
      { rootMargin: '-20% 0px -70% 0px' }
    )

    sectionIds.forEach((id) => {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    })

    return () => observer.disconnect()
  }, [])

  const toggleFaq = (index: number) => {
    setExpandedFaq(expandedFaq === index ? null : index)
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-explore-bg-start via-explore-bg-mid to-white flex flex-col">
      {/* Fixed Header + Nav Pills - locked at top */}
      <div className="fixed top-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-b border-warm-200 shadow-sm">
        {/* Main Header */}
        <div className="flex items-center justify-between px-4 lg:px-8 py-4 max-w-7xl mx-auto w-full">
          <button
            onClick={() => {
              if (isAuthenticated) {
                onNavigate('home', { mode: 'create' })
              } else {
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }
            }}
            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          >
            <span className="text-xl">🎁</span>
            <span className="text-xl font-semibold text-warm-900">
              MemryBox
            </span>
          </button>

          {/* Desktop: inline nav links in header */}
          <nav className="hidden md:flex items-center gap-8">
            {[
              { id: 'how-it-works', label: 'How It Works' },
              { id: 'ideas', label: 'Ideas' },
              { id: 'pricing', label: 'Pricing' },
              { id: 'faq', label: 'FAQ' }
            ].map(section => (
              <button
                key={section.id}
                onClick={() => {
                  setActiveSection(section.id)
                  const element = document.getElementById(section.id)
                  if (element) {
                    const headerOffset = 80
                    const elementPosition = element.getBoundingClientRect().top + window.scrollY - headerOffset
                    window.scrollTo({ top: elementPosition, behavior: 'smooth' })
                  }
                }}
                className={`text-sm font-medium transition-colors ${
                  activeSection === section.id
                    ? 'text-violet-600'
                    : 'text-warm-500 hover:text-warm-700'
                }`}
              >
                {section.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {/* Instagram follow link */}
            <a
              href="https://instagram.com/MemryBoxCo"
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-full hover:bg-warm-100 transition-colors group"
              aria-label="Follow us on Instagram"
            >
              <Instagram className={`w-5 h-5 ${isGiverMode ? 'text-violet-500 group-hover:text-violet-600' : 'text-primary-500 group-hover:text-primary-600'} transition-colors`} />
            </a>
            {/* Get Started button */}
            <button
              onClick={() => handleCtaClick('home', { mode: 'create' })}
              className={`px-4 py-2 rounded-full text-sm font-semibold ${isGiverMode ? 'bg-violet-500 hover:bg-violet-600' : 'bg-primary-500 hover:bg-primary-600'} text-white transition-colors`}
            >
              Get Started
            </button>
          </div>
        </div>

        {/* Mobile-only Nav Pills */}
        <div className="md:hidden px-4 pb-3 flex justify-center gap-6 overflow-x-auto scrollbar-hide">
          {[
            { id: 'how-it-works', label: 'How It Works' },
            { id: 'ideas', label: 'Ideas' },
            { id: 'pricing', label: 'Pricing' },
            { id: 'faq', label: 'FAQ' }
          ].map(section => (
            <button
              key={section.id}
              onClick={() => {
                setActiveSection(section.id)
                const element = document.getElementById(section.id)
                if (element) {
                  const headerOffset = 128
                  const elementPosition = element.getBoundingClientRect().top + window.scrollY - headerOffset
                  window.scrollTo({ top: elementPosition, behavior: 'smooth' })
                }
              }}
              className={`py-1 text-sm whitespace-nowrap transition-all border-b-2 ${
                activeSection === section.id
                  ? `${isGiverMode ? 'text-violet-600 border-violet-500' : 'text-primary-600 border-primary-500'} font-semibold`
                  : `text-warm-500 border-transparent hover:text-warm-700`
              }`}
            >
              {section.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content area */}
      <div className="px-4 lg:px-8 pt-32 md:pt-24 pb-20 max-w-7xl mx-auto w-full">

        {/* ===== HERO / HOW IT WORKS ===== */}
        <section id="how-it-works" className="scroll-mt-32 md:scroll-mt-24">

          {/* Desktop: Side-by-side hero */}
          <div className="lg:grid lg:grid-cols-2 lg:gap-16 lg:items-center lg:py-12">

            {/* Left: Text + CTAs */}
            <div className="text-center lg:text-left pb-2 lg:pb-0">
              <h2 className="text-2xl lg:text-5xl font-bold text-warm-900 tracking-tight lg:leading-tight">
                Jewelry that holds{' '}
                <span className="text-violet-600">their voice</span>
              </h2>
              <p className="hidden lg:block text-warm-500 text-lg mt-4 leading-relaxed max-w-lg">
                Transform meaningful jewelry and keepsakes into living memories. Attach voice messages, photos, and videos — the perfect gift for someone you love.
              </p>

              {/* Trust Badges */}
              <div className="flex justify-center lg:justify-start gap-6 mb-4 lg:mb-6 lg:mt-6">
                <div className="flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-violet-500" />
                  <span className="text-xs lg:text-sm text-warm-600">Encrypted</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Infinity className="w-4 h-4 text-violet-500" />
                  <span className="text-xs lg:text-sm text-warm-600">Forever</span>
                </div>
              </div>

              {/* CTAs */}
              <div className="text-center lg:text-left space-y-3 lg:flex lg:space-y-0 lg:gap-4">
                {/* Primary CTA */}
                <button
                  onClick={() => handleCtaClick('home', { mode: 'create' })}
                  className="relative overflow-hidden bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700 text-white px-8 py-4 rounded-2xl font-semibold text-lg shadow-lg hover:shadow-xl transition-all duration-300 active:scale-[0.98] w-full lg:w-auto group"
                >
                  <span className="relative z-10">Create a MemryBox</span>
                  <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
                </button>

                {/* Secondary CTA */}
                <button
                  onClick={() => handleCtaClick('home', { mode: 'explore' })}
                  className="bg-white border-2 border-warm-200 text-warm-700 px-8 py-4 rounded-2xl font-semibold text-lg shadow-soft hover:border-violet-300 hover:bg-violet-50/50 hover:text-violet-700 transition-all duration-300 active:scale-[0.98] w-full lg:w-auto"
                >
                  I Received a MemryBox
                </button>
              </div>
            </div>

            {/* Right: Video */}
            <div className="relative mt-4 lg:mt-0">
              <div className="relative rounded-2xl lg:rounded-3xl overflow-hidden shadow-xl border-2 border-violet-200">
                <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
                  <iframe
                    className="absolute inset-0 w-full h-full"
                    src="https://www.youtube.com/embed/IQKncDHaGzc?autoplay=1&mute=1&loop=1&playlist=IQKncDHaGzc"
                    title="MemryBox Demo"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </div>
              {/* Decorative glow behind video */}
              <div className="absolute -inset-4 -z-10 rounded-3xl blur-2xl opacity-20 bg-violet-400" />
            </div>
          </div>
        </section>

        {/* Section Divider */}
        <div className="flex items-center justify-center gap-3 py-2 mt-6 lg:mt-12 max-w-2xl mx-auto">
          <div className="flex-1 h-px bg-gradient-to-r from-transparent to-warm-300" />
          <div className="w-1.5 h-1.5 rounded-full bg-violet-300" />
          <div className="flex-1 h-px bg-gradient-to-l from-transparent to-warm-300" />
        </div>

        {/* ===== IDEAS ===== */}
        <section
          id="ideas"
          ref={(el) => el && sectionRefs.current.set('ideas', el)}
          className="scroll-mt-32 md:scroll-mt-24 mt-6 lg:mt-12"
        >
          {/* What if... */}
          <div className="text-center mb-4 lg:mb-10">
            <h2 className="text-2xl lg:text-5xl font-bold text-warm-800 font-serif">
              What if...
            </h2>
            <p className="hidden lg:block text-warm-400 mt-3 text-lg tracking-wide">
              Everyday objects hold the stories that matter most
            </p>
          </div>

          {/* Mobile: scrolling carousel */}
          <div className="md:hidden -mx-4 overflow-hidden mb-6">
            <div
              className="flex gap-4 px-4 pb-2 animate-carousel"
              style={{ width: 'max-content' }}
            >
              {[...whatIfScenarios, ...whatIfScenarios].map((item, idx) => (
                <div
                  key={idx}
                  className="w-52 flex-shrink-0 rounded-3xl overflow-hidden shadow-lg relative group"
                  style={{
                    backgroundImage: `url('${item.image}')`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center'
                  }}
                >
                  <div className={`absolute inset-0 bg-gradient-to-br ${item.gradient} opacity-85 group-hover:opacity-75 transition-opacity duration-300`} />
                  <div className="relative p-5 h-full flex flex-col">
                    <div className="text-2xl mb-3 tracking-wider drop-shadow">
                      {item.emojis}
                    </div>
                    <p className="text-warm-900 text-sm leading-relaxed flex-grow font-semibold drop-shadow-sm">
                      {item.scenario}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Desktop: bento magazine grid */}
          <div className="hidden md:grid lg:grid-cols-3 md:grid-cols-2 gap-4 mb-8" style={{ gridAutoRows: '200px' }}>
            {whatIfScenarios.map((item, idx) => {
              // Bento layout: card 0 is wide, card 1 is tall, card 4 is wide
              const isWide = idx === 0 || idx === 4
              const isTall = idx === 1
              return (
                <div
                  key={idx}
                  className={`rounded-2xl overflow-hidden relative group cursor-default ${
                    isWide ? 'lg:col-span-2' : ''
                  } ${isTall ? 'lg:row-span-2' : ''}`}
                >
                  {/* Background image with hover scale */}
                  <div
                    className="absolute inset-0 bg-cover bg-center transition-transform duration-700 ease-out group-hover:scale-110"
                    style={{ backgroundImage: `url('${item.image}')` }}
                  />
                  {/* Dark bottom gradient — lets the photo show */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                  {/* Content pinned to bottom */}
                  <div className="relative h-full flex flex-col justify-end p-5 lg:p-6">
                    <p className={`text-white font-semibold leading-snug drop-shadow-lg ${
                      isWide ? 'text-lg lg:text-xl max-w-md' : isTall ? 'text-lg' : 'text-base'
                    }`}>
                      {item.scenario}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>

          {/* How It Works - 3-Step Flow */}
          <div className="text-center mb-4 lg:mb-8 lg:mt-16">
            <h2 className="text-2xl lg:text-4xl font-bold text-warm-800">
              How It Works
            </h2>
            <p className="hidden lg:block text-warm-500 mt-2 text-lg">
              Three simple steps to preserve what matters
            </p>
          </div>

          {/* Mobile: compact 3-step */}
          <div className="md:hidden flex items-start justify-between gap-2 px-2">
            <div className="flex-1 text-center">
              <div className="w-12 h-12 mx-auto mb-2 rounded-xl flex items-center justify-center text-2xl bg-violet-100">
                📸
              </div>
              <p className="text-xs font-semibold text-warm-800">Snap your object</p>
            </div>
            <div className="flex items-center pt-5">
              <div className="w-6 h-0.5 bg-violet-300" />
              <div className="w-0 h-0 border-t-4 border-b-4 border-l-4 border-transparent border-l-violet-300" />
            </div>
            <div className="flex-1 text-center">
              <div className="w-12 h-12 mx-auto mb-2 rounded-xl flex items-center justify-center text-2xl bg-violet-100">
                💝
              </div>
              <p className="text-xs font-semibold text-warm-800">Add memories</p>
            </div>
            <div className="flex items-center pt-5">
              <div className="w-6 h-0.5 bg-violet-300" />
              <div className="w-0 h-0 border-t-4 border-b-4 border-l-4 border-transparent border-l-violet-300" />
            </div>
            <div className="flex-1 text-center">
              <div className="w-12 h-12 mx-auto mb-2 rounded-xl flex items-center justify-center text-2xl bg-violet-100">
                ✨
              </div>
              <p className="text-xs font-semibold text-warm-800">Share the magic</p>
            </div>
          </div>

          {/* Desktop: expanded 3-step cards */}
          <div className="hidden md:grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              {
                icon: <Camera className="w-7 h-7 text-violet-600" />,
                step: '01',
                title: 'Snap your object',
                desc: 'Take 5 photos of any meaningful object from different angles. Our AI learns to recognize it.'
              },
              {
                icon: <Upload className="w-7 h-7 text-violet-600" />,
                step: '02',
                title: 'Add memories',
                desc: 'Upload photos, videos, voice messages, and notes. Build a rich collection of memories inside.'
              },
              {
                icon: <Share2 className="w-7 h-7 text-violet-600" />,
                step: '03',
                title: 'Share the magic',
                desc: 'Invite loved ones by email. They scan the physical object to unlock and experience the memories.'
              }
            ].map((step, idx) => (
              <div key={idx} className="relative bg-white rounded-2xl p-8 border border-warm-100 shadow-soft text-center group hover:shadow-elevated hover:border-violet-100 transition-all duration-300">
                <div className="text-xs font-bold text-violet-400 uppercase tracking-widest mb-4">Step {step.step}</div>
                <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-violet-50 flex items-center justify-center group-hover:bg-violet-100 transition-colors">
                  {step.icon}
                </div>
                <h3 className="font-bold text-warm-800 text-lg mb-2">{step.title}</h3>
                <p className="text-warm-500 text-sm leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>

          {/* CSS Animations */}
          <style>{`
            @keyframes carousel-scroll {
              0% { transform: translateX(0); }
              100% { transform: translateX(calc(-224px * ${whatIfScenarios.length})); }
            }
            .animate-carousel {
              animation: carousel-scroll 40s linear infinite;
            }
            @keyframes fadeInUp {
              from {
                opacity: 0;
                transform: translateY(20px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }
            .fade-in-section {
              opacity: 0;
              transform: translateY(20px);
            }
            .fade-in-section.visible {
              animation: fadeInUp 0.6s ease-out forwards;
            }
            .testimonial-card {
              opacity: 0;
              transform: translateY(20px);
            }
            .testimonial-card.visible {
              animation: fadeInUp 0.5s ease-out forwards;
            }
            .subtle-texture {
              background-image: radial-gradient(circle at 1px 1px, rgba(0,0,0,0.03) 1px, transparent 0);
              background-size: 24px 24px;
            }
          `}</style>
        </section>

        {/* Section Divider */}
        <div className="flex items-center justify-center gap-3 py-2 mt-6 lg:mt-12 max-w-2xl mx-auto">
          <div className="flex-1 h-px bg-gradient-to-r from-transparent to-warm-300" />
          <div className="w-1.5 h-1.5 rounded-full bg-violet-300" />
          <div className="flex-1 h-px bg-gradient-to-l from-transparent to-warm-300" />
        </div>

        {/* ===== SOCIAL PROOF ===== */}
        <section
          id="social-proof"
          ref={(el) => el && sectionRefs.current.set('social-proof', el)}
          className={`-mx-4 lg:-mx-8 px-4 lg:px-8 py-6 lg:py-16 bg-warm-50/50 subtle-texture fade-in-section ${visibleSections.has('social-proof') ? 'visible' : ''}`}
        >
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-4 lg:mb-10">
              <h2 className="text-2xl lg:text-4xl font-bold text-warm-800">
                What People Are Saying
              </h2>
            </div>

            {/* Mobile: stacked, Desktop: 3-column grid */}
            <div className="space-y-3 md:space-y-0 md:grid md:grid-cols-3 md:gap-6 max-w-5xl mx-auto">
              {testimonials.map((testimonial, idx) => (
                <div
                  key={idx}
                  className={`relative bg-white rounded-2xl p-6 lg:p-8 border border-warm-100 shadow-soft overflow-hidden testimonial-card ${visibleSections.has('social-proof') ? 'visible' : ''}`}
                  style={{ animationDelay: `${idx * 150}ms` }}
                >
                  {/* Decorative quote mark */}
                  <div className="absolute -top-2 -left-1 text-6xl lg:text-7xl font-serif text-violet-100 select-none">
                    &ldquo;
                  </div>
                  <p className="relative text-warm-700 text-sm lg:text-base leading-relaxed mb-4 pl-4">
                    {testimonial.quote}
                  </p>
                  <div className="flex items-center gap-3 pl-4">
                    <div className="w-8 h-8 lg:w-10 lg:h-10 rounded-full flex items-center justify-center text-xs lg:text-sm font-bold text-white bg-violet-400">
                      {testimonial.author.charAt(0)}
                    </div>
                    <p className="text-warm-600 text-sm lg:text-base font-semibold">
                      {testimonial.author}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section Divider */}
        <div className="flex items-center justify-center gap-3 py-2 mt-6 lg:mt-12 max-w-2xl mx-auto">
          <div className="flex-1 h-px bg-gradient-to-r from-transparent to-warm-300" />
          <div className="w-1.5 h-1.5 rounded-full bg-violet-300" />
          <div className="flex-1 h-px bg-gradient-to-l from-transparent to-warm-300" />
        </div>

        {/* ===== PRICING ===== */}
        <section
          id="pricing"
          ref={(el) => el && sectionRefs.current.set('pricing', el)}
          className={`scroll-mt-32 md:scroll-mt-24 mt-6 lg:mt-12 fade-in-section ${visibleSections.has('pricing') ? 'visible' : ''}`}
        >
          <div className="text-center mb-6 lg:mb-10">
            <h2 className="text-2xl lg:text-4xl font-bold text-warm-800 mb-2">
              Simple Pricing
            </h2>
            <span className="inline-block bg-violet-100 text-violet-700 text-xs lg:text-sm font-semibold px-3 py-1 rounded-full mb-2">
              The perfect gift
            </span>
            <p className="text-warm-600 text-sm lg:text-base">
              One price. Everything included. Forever yours.
            </p>
          </div>

          {/* Main Pricing Card - centered on desktop */}
          <div className="max-w-md mx-auto">
            <div className="bg-gradient-to-br from-violet-500 via-violet-600 to-violet-700 rounded-3xl p-6 lg:p-10 shadow-large text-white">
              {/* Price */}
              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-white/20 rounded-2xl mb-4">
                  <span className="text-3xl">🎁</span>
                </div>
                <div className="flex items-baseline justify-center gap-1">
                  <span className="text-5xl lg:text-6xl font-bold">$29</span>
                  <span className="text-white/70 text-lg">one-time</span>
                </div>
                <p className="text-white/80 mt-2">
                  The gift they'll treasure forever
                </p>
              </div>

              {/* Divider */}
              <div className="border-t border-white/20 my-5" />

              {/* Features */}
              <ul className="space-y-3 mb-6">
                {includedFeatures.map((feature, idx) => (
                  <li key={idx} className="flex items-center gap-3">
                    <div className="w-5 h-5 bg-emerald-400 rounded-full flex items-center justify-center flex-shrink-0">
                      <Check className="w-3 h-3 text-white" />
                    </div>
                    <span className={idx === 0 ? "text-white font-bold" : "text-white/90"}>{feature}</span>
                  </li>
                ))}
              </ul>

              {/* CTA */}
              <button
                onClick={() => handleCtaClick('home', { mode: 'create' })}
                className="w-full bg-white text-violet-600 py-4 rounded-xl font-bold text-lg shadow-btn hover:bg-warm-50 transition-all"
              >
                Create Your MemryBox
              </button>
            </div>
          </div>
        </section>

        {/* Section Divider */}
        <div className="flex items-center justify-center gap-3 py-2 mt-6 lg:mt-12 max-w-2xl mx-auto">
          <div className="flex-1 h-px bg-gradient-to-r from-transparent to-warm-300" />
          <div className="w-1.5 h-1.5 rounded-full bg-violet-300" />
          <div className="flex-1 h-px bg-gradient-to-l from-transparent to-warm-300" />
        </div>

        {/* ===== FAQ ===== */}
        <section
          id="faq"
          ref={(el) => el && sectionRefs.current.set('faq', el)}
          className={`-mx-4 lg:-mx-8 px-4 lg:px-8 py-6 lg:py-16 bg-warm-50/50 subtle-texture scroll-mt-32 md:scroll-mt-24 fade-in-section ${visibleSections.has('faq') ? 'visible' : ''}`}
        >
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-4 lg:mb-10">
              <h2 className="text-2xl lg:text-4xl font-bold text-warm-800 mb-1">
                Frequently Asked Questions
              </h2>
              <p className="text-warm-600 text-sm lg:text-base">
                Everything you need to know
              </p>
            </div>

            <div className="space-y-3">
              {faqs.map((faq, index) => (
                <div
                  key={index}
                  className={`bg-white rounded-2xl border shadow-soft overflow-hidden transition-all duration-300 ${
                    expandedFaq === index
                      ? 'border-violet-200 shadow-md'
                      : 'border-warm-200'
                  }`}
                >
                  <button
                    onClick={() => toggleFaq(index)}
                    className={`w-full px-5 lg:px-7 py-4 lg:py-5 flex items-center justify-between text-left transition-colors duration-200 ${
                      expandedFaq === index
                        ? 'bg-violet-50/50'
                        : 'hover:bg-warm-50'
                    }`}
                  >
                    <span className={`font-semibold pr-4 lg:text-base transition-colors duration-200 ${
                      expandedFaq === index
                        ? 'text-violet-700'
                        : 'text-warm-800'
                    }`}>{faq.question}</span>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-300 ${
                      expandedFaq === index
                        ? 'bg-violet-500 rotate-180'
                        : 'bg-warm-100'
                    }`}>
                      <ChevronDown className={`w-4 h-4 transition-colors duration-200 ${
                        expandedFaq === index ? 'text-white' : 'text-warm-500'
                      }`} />
                    </div>
                  </button>
                  <div
                    className="grid transition-all duration-300 ease-in-out"
                    style={{
                      gridTemplateRows: expandedFaq === index ? '1fr' : '0fr'
                    }}
                  >
                    <div className="overflow-hidden">
                      <div className="px-5 lg:px-7 pb-4 lg:pb-6 pt-2">
                        <p className="text-warm-600 text-sm lg:text-base leading-relaxed whitespace-pre-line">
                          {faq.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ===== SUPPORT & FEEDBACK ===== */}
        <section id="support" className="scroll-mt-32 md:scroll-mt-24 mt-6 lg:mt-12">
          <div className="bg-warm-50 rounded-2xl p-5 lg:p-8 border border-warm-100 text-center max-w-lg mx-auto">
            <Instagram className="w-6 h-6 text-violet-500 mx-auto mb-2" />
            <h3 className="font-semibold text-warm-800 mb-1 lg:text-lg">Questions or Feedback?</h3>
            <p className="text-warm-600 text-sm lg:text-base mb-3">I'd love to hear from you!</p>
            <a
              href="https://ig.me/m/MemryBoxCo"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors bg-violet-100 text-violet-700 hover:bg-violet-200"
            >
              <Instagram className="w-4 h-4" />
              @MemryBoxCo
            </a>
            <p className="text-warm-500 text-xs mt-3">I typically respond within 24 hours</p>
          </div>
        </section>

        {/* ===== NEWSLETTER SIGNUP ===== */}
        <section className="mt-8 lg:mt-16 -mx-4 lg:-mx-8 px-4 lg:px-8 py-8 lg:py-12 bg-gradient-to-br from-primary-50 to-violet-50 border-t border-b border-warm-200">
          <div className="max-w-md mx-auto text-center">
            <h3 className="text-xl lg:text-2xl font-serif font-semibold text-warm-800 mb-2">
              Stay Updated
            </h3>
            <p className="text-warm-600 text-sm lg:text-base mb-4">
              Get notified about new features, updates, and special offers
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                const emailInput = form.elements.namedItem('email') as HTMLInputElement
                const email = emailInput.value

                if (!email || !email.includes('@')) {
                  showToastNotification('Please enter a valid email address', 'error')
                  return
                }

                try {
                  const response = await fetch(`${API_CONFIG.BASE_URL}/newsletter/signup`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email })
                  })

                  const data = await response.json()

                  if (data.success) {
                    showToastNotification('Thanks for signing up! 🎉', 'success')
                    emailInput.value = ''
                  } else {
                    showToastNotification(data.error || 'Failed to sign up. Please try again.', 'error')
                  }
                } catch (error) {
                  console.error('Newsletter signup error:', error)
                  showToastNotification('Failed to sign up. Please try again.', 'error')
                }
              }}
              className="flex gap-2"
            >
              <input
                type="email"
                name="email"
                placeholder="your@email.com"
                required
                className="flex-1 px-4 py-2.5 rounded-lg border border-warm-300 focus:border-primary-500 focus:ring-2 focus:ring-primary-200 outline-none text-warm-800 text-sm"
              />
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg font-medium text-sm text-white transition-all bg-violet-600 hover:bg-violet-700 shadow-sm hover:shadow-md"
              >
                Join
              </button>
            </form>

            {/* Inline Toast Notification */}
            {showToast && (
              <div className="mt-3 animate-in slide-in-from-top-2 fade-in duration-300">
                <div className={`rounded-xl shadow-soft px-4 py-3 flex items-center gap-2.5 backdrop-blur-xl border ${
                  toastType === 'success'
                    ? 'bg-white/95 border-warm-200/50'
                    : 'bg-white/95 border-warm-300/50'
                }`}>
                  {toastType === 'success' ? (
                    <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <X className="w-4 h-4 text-warm-500 flex-shrink-0" />
                  )}
                  <p className="text-warm-700 text-sm font-medium">{toastMessage}</p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ===== FOOTER ===== */}
        <section id="legal" className="pt-4 mt-6 lg:mt-12 border-t border-warm-200">
          {/* Desktop: multi-column footer */}
          <div className="hidden lg:grid lg:grid-cols-3 gap-8 py-8 max-w-4xl mx-auto">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xl">🎁</span>
                <span className="text-lg font-semibold text-warm-800">MemryBox</span>
              </div>
              <p className="text-warm-500 text-sm leading-relaxed">
                Transform physical objects into digital memory capsules. Made with love in Atlanta.
              </p>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-warm-700 uppercase tracking-wider mb-3">Legal</h4>
              <div className="flex flex-col gap-2">
                <a href="#/terms" className="text-warm-500 hover:text-violet-600 text-sm transition-colors">Terms of Service</a>
                <a href="#/privacy" className="text-warm-500 hover:text-violet-600 text-sm transition-colors">Privacy Policy</a>
                <a href="#/cookies" className="text-warm-500 hover:text-violet-600 text-sm transition-colors">Cookie Policy</a>
              </div>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-warm-700 uppercase tracking-wider mb-3">Connect</h4>
              <div className="flex flex-col gap-2">
                <a href="https://instagram.com/MemryBoxCo" target="_blank" rel="noopener noreferrer" className="text-warm-500 hover:text-violet-600 text-sm transition-colors inline-flex items-center gap-1.5">
                  <Instagram className="w-4 h-4" /> @MemryBoxCo
                </a>
                <button
                  onClick={() => setShowChangelog(true)}
                  className="text-warm-500 hover:text-violet-600 text-sm transition-colors inline-flex items-center gap-1.5 text-left"
                >
                  <Sparkles className="w-4 h-4" /> What's New in v1.1.0
                </button>
              </div>
            </div>
          </div>

          {/* Mobile: compact footer */}
          <div className="lg:hidden text-center">
            <h3 className="text-sm font-semibold text-warm-500 uppercase tracking-wider mb-4">
              Legal
            </h3>
            <div className="flex flex-wrap justify-center gap-3">
              <a href="#/terms" className="text-warm-600 hover:text-violet-600 text-sm font-medium transition-colors">
                Terms of Service
              </a>
              <span className="text-warm-300">|</span>
              <a href="#/privacy" className="text-warm-600 hover:text-violet-600 text-sm font-medium transition-colors">
                Privacy Policy
              </a>
              <span className="text-warm-300">|</span>
              <a href="#/cookies" className="text-warm-600 hover:text-violet-600 text-sm font-medium transition-colors">
                Cookie Policy
              </a>
            </div>

            <div className="mt-6 space-y-2">
              <button
                onClick={() => setShowChangelog(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors bg-violet-100 text-violet-700 hover:bg-violet-200"
              >
                <Sparkles className="w-3 h-3" />
                What's New in v1.1.0
              </button>
              <p className="text-warm-400 text-xs">
                Made with{' '}
                <Heart className="w-3 h-3 inline text-red-400" fill="currentColor" />{' '}
                in Atlanta
              </p>
            </div>
          </div>

          {/* Desktop copyright */}
          <div className="hidden lg:block border-t border-warm-100 mt-6 pt-6 pb-4 text-center">
            <p className="text-warm-400 text-xs">
              Made with{' '}
              <Heart className="w-3 h-3 inline text-red-400" fill="currentColor" />{' '}
              in Atlanta
            </p>
          </div>
        </section>
      </div>

      {/* Desktop QR Modal - shown when desktop users click CTAs */}
      <DesktopQRModal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
      />

      {/* Legal Modal */}
      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[80dvh] overflow-hidden shadow-xl flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-warm-200">
              <h2 className="text-lg font-semibold text-warm-800">
                {legalModal === 'terms' && 'Terms of Service'}
                {legalModal === 'privacy' && 'Privacy Policy'}
                {legalModal === 'cookies' && 'Cookie Policy'}
              </h2>
              <button
                onClick={() => {
                  setLegalModal(null)
                  window.history.pushState(null, '', '#/')
                }}
                className="p-2 hover:bg-warm-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-warm-500" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {legalModal === 'terms' && (
                <div className="prose prose-sm text-warm-700 space-y-4">
                  <p className="text-xs text-warm-500">Last updated: December 2025</p>

                  <h3 className="text-base font-semibold text-warm-800">1. Acceptance of Terms</h3>
                  <p className="text-sm">By accessing or using MemryBox ("the Service"), you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use the Service.</p>

                  <h3 className="text-base font-semibold text-warm-800">2. Description of Service</h3>
                  <p className="text-sm">MemryBox is a digital memory preservation platform that allows users to attach digital memories (photos, videos, audio, and text) to physical objects using AI-powered object recognition technology.</p>

                  <h3 className="text-base font-semibold text-warm-800">3. User Accounts</h3>
                  <p className="text-sm">You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. You must be at least 13 years old to use this Service.</p>

                  <h3 className="text-base font-semibold text-warm-800">4. User Content</h3>
                  <p className="text-sm">You retain ownership of all content you upload to MemryBox. By uploading content, you grant us a limited license to store, process, and display your content solely for the purpose of providing the Service. We do not claim ownership of your memories.</p>

                  <h3 className="text-base font-semibold text-warm-800">5. Acceptable Use</h3>
                  <p className="text-sm">You agree not to upload content that is illegal, harmful, threatening, abusive, defamatory, or otherwise objectionable. We reserve the right to remove content that violates these terms.</p>

                  <h3 className="text-base font-semibold text-warm-800">6. Privacy</h3>
                  <p className="text-sm">Your privacy is important to us. Please review our Privacy Policy to understand how we collect, use, and protect your information.</p>

                  <h3 className="text-base font-semibold text-warm-800">7. Data Storage</h3>
                  <p className="text-sm">We use industry-standard encryption to protect your memories. Your content is stored securely in the cloud with redundant backups. We commit to preserving your memories for as long as your account remains active.</p>

                  <h3 className="text-base font-semibold text-warm-800">8. Limitation of Liability</h3>
                  <p className="text-sm">MemryBox is provided "as is" without warranties of any kind. We are not liable for any indirect, incidental, or consequential damages arising from your use of the Service.</p>

                  <h3 className="text-base font-semibold text-warm-800">9. Changes to Terms</h3>
                  <p className="text-sm">We may update these terms from time to time. We will notify you of significant changes via email or through the Service. Continued use after changes constitutes acceptance.</p>

                  <h3 className="text-base font-semibold text-warm-800">10. Contact</h3>
                  <p className="text-sm">For questions about these Terms, please DM us on Instagram <a href="https://ig.me/m/MemryBoxCo" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline">@MemryBoxCo</a></p>
                </div>
              )}

              {legalModal === 'privacy' && (
                <div className="prose prose-sm text-warm-700 space-y-4">
                  <p className="text-xs text-warm-500">Last updated: December 2025</p>

                  <h3 className="text-base font-semibold text-warm-800">1. Information We Collect</h3>
                  <p className="text-sm"><strong>Account Information:</strong> Email address, name (optional), and wallet address for authentication.</p>
                  <p className="text-sm"><strong>Content:</strong> Photos, videos, audio recordings, and text that you upload to create memories.</p>
                  <p className="text-sm"><strong>Object Data:</strong> Images of physical objects you register for object recognition.</p>
                  <p className="text-sm"><strong>Usage Data:</strong> Information about how you interact with our Service, including access times and features used.</p>

                  <h3 className="text-base font-semibold text-warm-800">2. How We Use Your Information</h3>
                  <p className="text-sm">We use your information to:</p>
                  <ul className="text-sm list-disc list-inside space-y-1">
                    <li>Provide and improve the MemryBox service</li>
                    <li>Process object recognition to link memories to physical items</li>
                    <li>Send you important notifications about your account and MemryBoxes</li>
                    <li>Respond to your support requests</li>
                  </ul>

                  <h3 className="text-base font-semibold text-warm-800">3. Data Storage & Security</h3>
                  <p className="text-sm">Your memories are encrypted at rest and in transit. We use secure cloud storage with geographic redundancy to ensure your memories are safe and accessible.</p>

                  <h3 className="text-base font-semibold text-warm-800">4. Data Sharing</h3>
                  <p className="text-sm">We do not sell your personal information. We only share data with:</p>
                  <ul className="text-sm list-disc list-inside space-y-1">
                    <li>Service providers who help us operate (cloud storage, AI processing)</li>
                    <li>Recipients you explicitly choose to share MemryBoxes with</li>
                    <li>Law enforcement when required by law</li>
                  </ul>

                  <h3 className="text-base font-semibold text-warm-800">5. Your Rights</h3>
                  <p className="text-sm">You have the right to:</p>
                  <ul className="text-sm list-disc list-inside space-y-1">
                    <li>Access and download your data</li>
                    <li>Delete your account and associated data</li>
                    <li>Opt out of non-essential communications</li>
                  </ul>

                  <h3 className="text-base font-semibold text-warm-800">6. Children's Privacy</h3>
                  <p className="text-sm">MemryBox is not intended for children under 13. We do not knowingly collect information from children under 13.</p>

                  <h3 className="text-base font-semibold text-warm-800">7. Contact Us</h3>
                  <p className="text-sm">For privacy-related questions, DM us on Instagram <a href="https://ig.me/m/MemryBoxCo" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline">@MemryBoxCo</a></p>
                </div>
              )}

              {legalModal === 'cookies' && (
                <div className="prose prose-sm text-warm-700 space-y-4">
                  <p className="text-xs text-warm-500">Last updated: December 2025</p>

                  <h3 className="text-base font-semibold text-warm-800">1. What Are Cookies?</h3>
                  <p className="text-sm">Cookies are small text files stored on your device when you visit a website. They help websites remember your preferences and improve your experience.</p>

                  <h3 className="text-base font-semibold text-warm-800">2. How We Use Cookies</h3>
                  <p className="text-sm">MemryBox uses cookies and similar technologies for:</p>
                  <ul className="text-sm list-disc list-inside space-y-1">
                    <li><strong>Authentication:</strong> To keep you logged in securely</li>
                    <li><strong>Preferences:</strong> To remember your settings and choices</li>
                    <li><strong>Security:</strong> To protect against unauthorized access</li>
                    <li><strong>Analytics:</strong> To understand how users interact with our Service (anonymized)</li>
                  </ul>

                  <h3 className="text-base font-semibold text-warm-800">3. Types of Cookies We Use</h3>
                  <p className="text-sm"><strong>Essential Cookies:</strong> Required for the Service to function. Cannot be disabled.</p>
                  <p className="text-sm"><strong>Functional Cookies:</strong> Remember your preferences and settings.</p>
                  <p className="text-sm"><strong>Analytics Cookies:</strong> Help us understand usage patterns to improve the Service.</p>

                  <h3 className="text-base font-semibold text-warm-800">4. Third-Party Cookies</h3>
                  <p className="text-sm">We use limited third-party services that may set their own cookies:</p>
                  <ul className="text-sm list-disc list-inside space-y-1">
                    <li>Authentication providers (for secure login)</li>
                    <li>Cloud storage providers (for content delivery)</li>
                  </ul>

                  <h3 className="text-base font-semibold text-warm-800">5. Managing Cookies</h3>
                  <p className="text-sm">You can control cookies through your browser settings. Note that disabling essential cookies may prevent you from using MemryBox.</p>

                  <h3 className="text-base font-semibold text-warm-800">6. Local Storage</h3>
                  <p className="text-sm">We also use browser local storage to remember your MemryBox associations and preferences locally on your device for faster access.</p>

                  <h3 className="text-base font-semibold text-warm-800">7. Contact Us</h3>
                  <p className="text-sm">Questions about our cookie practices? DM us on Instagram <a href="https://ig.me/m/MemryBoxCo" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline">@MemryBoxCo</a></p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-warm-200">
              <button
                onClick={() => {
                  setLegalModal(null)
                  window.history.pushState(null, '', '#/')
                }}
                className="w-full py-3 bg-violet-500 hover:bg-violet-600 text-white rounded-xl font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Changelog Modal */}
      {showChangelog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[80dvh] overflow-hidden shadow-xl flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-warm-200">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-violet-500" />
                <h2 className="text-lg font-semibold text-warm-800">What's New</h2>
              </div>
              <button
                onClick={() => setShowChangelog(false)}
                className="p-2 hover:bg-warm-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-warm-500" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {changelog.map((release, idx) => (
                <div key={idx} className="space-y-4">
                  {/* Version Header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-violet-100 text-violet-700">
                        v{release.version}
                      </span>
                      <span className="text-sm font-medium text-warm-800">{release.title}</span>
                    </div>
                    <span className="text-xs text-warm-500">{release.date}</span>
                  </div>

                  {/* Release Notes */}
                  {release.notes && (
                    <p className="text-sm text-warm-600 bg-warm-50 rounded-xl p-3 border border-warm-100">
                      {release.notes}
                    </p>
                  )}

                  {/* Highlights */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-warm-500 uppercase tracking-wider">Highlights</h4>
                    <ul className="space-y-2">
                      {release.highlights.map((highlight, hIdx) => (
                        <li key={hIdx} className="flex items-start gap-2 text-sm text-warm-700">
                          <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-violet-500" />
                          <span>{highlight}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-warm-200">
              <button
                onClick={() => setShowChangelog(false)}
                className="w-full py-3 bg-violet-500 hover:bg-violet-600 text-white rounded-xl font-medium transition-colors"
              >
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  )
}
