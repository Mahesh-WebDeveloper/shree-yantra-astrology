import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Diamond,
  FileText,
  Flower2,
  HeartHandshake,
  Languages,
  Leaf,
  MapPin,
  MoonStar,
  Octagon,
  Orbit,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Sun,
  Telescope,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLang } from '@/i18n/LangProvider'
import { Download } from '@/atelier/Shell'
import { journeys, questions } from '@/atelier/content'

function Engraving() {
  return (
    <svg
      className="engraving"
      viewBox="0 0 600 600"
      fill="none"
      aria-hidden="true"
    >
      {[148, 189, 197, 241, 248, 273].map((r) => (
        <circle key={r} cx="300" cy="300" r={r} />
      ))}
      {Array.from({ length: 120 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + i * 3 + ' 300 300)'}
          d={'M300 52v' + (i % 10 === 0 ? 19 : i % 5 === 0 ? 12 : 4)}
        />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={'rotate(' + i * 30 + ' 300 300)'}>
          <path d="M300 103v49M300 26l3 6-3 6-3-6z" />
          <text
            x="300"
            y="91"
            stroke="none"
            fill="currentColor"
            fontSize="13"
            textAnchor="middle"
          >
            {String.fromCodePoint(0x2648 + i, 0xfe0e)}
          </text>
        </g>
      ))}
      <path d="m300 105 169 292H131zm0 390L131 203h338z" />
    </svg>
  )
}
function Phone({
  name,
  alt,
  hero = false,
}: {
  name: string
  alt: string
  hero?: boolean
}) {
  return (
    <div className={'device ' + (hero ? 'hero-device' : '')}>
      <img
        key={name}
        src={'/atelier/' + name + '.webp'}
        alt={alt}
        width="540"
        height="1100"
        decoding="async"
        loading={hero ? 'eager' : 'lazy'}
      />
    </div>
  )
}
function Hero() {
  const { hi } = useLang(),
    [slide, setSlide] = useState(0)
  const slides = [
    ['home', 'Home', 'मुखपृष्ठ'],
    ['kundli', 'Birth chart', 'जन्म कुंडली'],
    ['library', 'Library', 'ग्रंथालय'],
  ]
  const [name, en, h] = slides[slide]
  return (
    <section className="hero-royal royal-wrap">
      <div className="hero-copy">
        <div className="seal">
          <i />{' '}
          {hi
            ? 'वैदिक ज्योतिष · लाहिड़ी अयनांश'
            : 'VEDIC JYOTISH · LAHIRI AYANAMSA'}
        </div>
        <h1>
          {hi ? 'आपकी कुंडली।' : 'Your Kundli.'}
          <br />
          <em>{hi ? 'आपके दिन की लय।' : 'Your daily rhythm.'}</em>
        </h1>
        <p>
          {hi
            ? 'अपने जन्म की कुंडली समझें, शहर का पंचांग देखें और उन ग्रंथों से जुड़ें जिनके साथ आप बड़े हुए हैं।'
            : 'Read your birth chart, plan with your city’s Panchang, and return to the sacred texts you grew up with.'}
        </p>
        <div className="hero-buttons">
          <Download storeBadge />
          <a className="outline-action" href="#features">
            <Play size={14} />
            {hi ? 'ऐप की झलक देखें' : 'Explore app previews'}
          </a>
        </div>
        <ul className="hero-trust">
          {[
            [Orbit, hi ? '१६ वर्ग कुंडलियाँ' : '16 Varga charts'],
            [MapPin, hi ? 'स्थानीय पंचांग' : 'City-wise Panchang'],
            [Languages, hi ? 'हिंदी और अंग्रेज़ी' : 'Hindi & English'],
          ].map(([Icon, label]) => {
            const I = Icon as typeof Orbit
            return (
              <li key={String(label)}>
                <I />
                {String(label)}
              </li>
            )
          })}
        </ul>
      </div>
      <div className="hero-stage">
        <Engraving />
        <Phone name={name} alt={hi ? h : en} hero />
        <div className="float-tag tag-a">
          <Orbit />
          <span>
            {hi ? 'वर्ग कुंडलियाँ' : 'Divisional charts'}
            <b>D1 — D60</b>
          </span>
        </div>
        <div className="float-tag tag-b">
          <FileText />
          <span>
            {hi ? 'जन्म पत्रिका' : 'Janam Patrika'}
            <b>{hi ? 'वैदिक PDF' : 'Vedic PDF'}</b>
          </span>
        </div>
        <div className="hero-pager">
          <button
            aria-label={hi ? 'पिछली स्क्रीन' : 'Previous screen'}
            onClick={() => setSlide((slide + 2) % 3)}
          >
            <ChevronLeft />
          </button>
          <span>{hi ? h : en}</span>
          {slides.map((s, i) => (
            <i className={i === slide ? 'current' : ''} key={s[0]} />
          ))}
          <button
            aria-label={hi ? 'अगली स्क्रीन' : 'Next screen'}
            onClick={() => setSlide((slide + 1) % 3)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
    </section>
  )
}
function Features() {
  const { hi } = useLang(),
    l = hi ? 1 : 0,
    [active, setActive] = useState(0),
    j = journeys[active]
  const icons = [Orbit, Flower2, HeartHandshake, MoonStar, Sun, BookOpen]
  return (
    <section className="editorial" id="features">
      <small className="kicker">
        <Compass />
        {hi ? 'ऐप के भीतर' : 'INSIDE THE APP'}
      </small>
      <h2>
        {hi ? 'अपनी रुचि से शुरुआत करें।' : 'Where would you like to begin?'}
      </h2>
      <div className="journey">
        <div className="journey-controls">
          {journeys.map((it, i) => {
            const I = icons[i]
            return (
              <button
                key={it.img}
                aria-pressed={active === i}
                className={active === i ? 'chosen' : ''}
                onClick={() => setActive(i)}
              >
                <I />
                {it.title[l]}
                <ChevronRight />
              </button>
            )
          })}
        </div>
        <div className="journey-device">
          <Phone name={j.img} alt={j.detail[l]} />
        </div>
        <div className="journey-text" aria-live="polite">
          <h3>{j.detail[l]}</h3>
          <ul>
            {j.benefits.map((b) => (
              <li key={b[0]}>
                <Check size={15} />
                {b[l]}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
const tiles = [
  [
    'kundli',
    'orbits',
    'Birth charts',
    'जन्म कुंडली',
    'Explore the Lagna, Moon and divisional charts.',
    'लग्न, चंद्र और वर्ग कुंडलियाँ एक साथ देखें।',
    Orbit,
  ],
  [
    'janam-patri',
    'heirloom',
    'Naamkaran',
    'शिशु नामकरण',
    'From a birth syllable to a keepsake Patrika.',
    'जन्माक्षर से शुभ नाम और सहेजने योग्य पत्रिका तक।',
    Flower2,
  ],
  [
    'kundli-match',
    '',
    'Kundli Milan',
    'कुंडली मिलान',
    'Read the full 36-guna match.',
    '३६ गुणों का पूरा मिलान समझें।',
    HeartHandshake,
  ],
  [
    'rashifal',
    '',
    'Personal Rashifal',
    'आपका राशिफल',
    'Read the days and seasons ahead.',
    'दिन, सप्ताह, महीना और साल का फल पढ़ें।',
    MoonStar,
  ],
  [
    'muhurat',
    'sundial',
    'Muhurat & Vrat',
    'मुहूर्त और व्रत',
    'Plan ceremonies around the local sky.',
    'अपने शहर के अनुसार शुभ समय चुनें।',
    Sun,
  ],
  [
    'vastu',
    '',
    'Vastu & numerology',
    'वास्तु और अंकशास्त्र',
    'Explore the compass and your birth numbers.',
    'दिशाएँ पहचानें और जन्मांक का अर्थ जानें।',
    Compass,
  ],
  [
    'library',
    'manuscript',
    'Sacred library',
    'भक्ति ग्रंथालय',
    'Keep a verse or a favourite Aarti close.',
    'मनपसंद श्लोक या आरती से जुड़ें।',
    BookOpen,
  ],
] as const
function Bento() {
  const { hi } = useLang()
  return (
    <section className="editorial" id="collection">
      <small className="kicker">
        <Diamond />
        {hi ? 'सेवा संग्रह' : 'THE COLLECTION'}
      </small>
      <h2>{hi ? 'एक ऐप, कई परंपराएँ।' : 'Many traditions. One app.'}</h2>
      <div className="bento">
        {tiles.map(([path, img, en, h, body, bhi, I], i) => (
          <article
            key={path}
            className={'tile tile-' + i}
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse') {
                const r = e.currentTarget.getBoundingClientRect()
                e.currentTarget.style.setProperty(
                  '--x',
                  e.clientX - r.left + 'px',
                )
                e.currentTarget.style.setProperty(
                  '--y',
                  e.clientY - r.top + 'px',
                )
              }
            }}
          >
            {i === 0 && (
              <svg
                className="tile-drawing"
                viewBox="0 0 90 90"
                aria-hidden="true"
              >
                <rect x="6" y="6" width="78" height="78" />
                <path d="m45 6 39 39-39 39L6 45zM6 6l78 78M84 6 6 84" />
              </svg>
            )}
            {i === 2 && (
              <svg
                className="tile-drawing"
                viewBox="0 0 90 90"
                aria-hidden="true"
              >
                <circle cx="45" cy="45" r="37" strokeDasharray="3 4" />
                <circle cx="45" cy="45" r="31" />
                <text x="45" y="53" textAnchor="middle">
                  36
                </text>
              </svg>
            )}
            {i === 5 && <Compass className="tile-drawing" aria-hidden="true" />}
            {img && (
              <img src={'/atelier/' + img + '.webp'} alt="" loading="lazy" />
            )}
            <I />
            <div>
              <h3>{hi ? h : en}</h3>
              <p>{hi ? bhi : body}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
function Library() {
  const { hi } = useLang()
  return (
    <section className="editorial" id="library">
      <div className="reading-room">
        <img
          className="book-art"
          src="/atelier/manuscript.webp"
          alt=""
          loading="lazy"
        />
        <div className="room-copy">
          <small className="kicker">
            <BookOpen />
            {hi ? 'भक्ति ग्रंथालय' : 'THE READING ROOM'}
          </small>
          <h2>
            {hi
              ? 'कुछ पल, ग्रंथों के संग।'
              : 'A little time with the timeless.'}
          </h2>
          <p>
            {hi
              ? 'गीता के एक श्लोक से शुरू करें, रामायण का एक सर्ग पढ़ें या दिन की शुरुआत आरती से करें।'
              : 'Begin with a verse from the Gita, read a sarga of the Ramayana, or let an Aarti open your morning.'}
          </p>
          <div className="book-links">
            {[
              ['/gita', 'Bhagavad Gita', 'भगवद्गीता'],
              ['/ramayan', 'Valmiki Ramayana', 'वाल्मीकि रामायण'],
              ['/ramcharitmanas', 'Ramcharitmanas', 'रामचरितमानस'],
              ['/vedas', 'Four Vedas', 'चार वेद'],
              ['/library', '18 Mahapuranas', '१८ महापुराण'],
              ['/hanuman-chalisa', 'Hanuman Chalisa', 'हनुमान चालीसा'],
            ].map(([p, en, h]) => (
              <span key={p}>{hi ? h : en}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
function Pillars() {
  const { hi } = useLang()
  return (
    <section className="editorial principles">
      <small className="kicker">
        <Leaf />
        {hi ? 'हमारी परंपरा' : 'OUR APPROACH'}
      </small>
      <h2>{hi ? 'भरोसे की बुनियाद।' : 'What goes into every reading.'}</h2>
      <div>
        {[
          [
            Telescope,
            'Rooted in the sky',
            'आकाश से जुड़ी गणना',
            'Your birthplace, birth time and the local sunrise give each chart and calendar its bearings.',
            'जन्मस्थान और जन्म समय कुंडली का आधार हैं। आपके शहर का सूर्योदय पंचांग को स्थानीय बनाता है।',
          ],
          [
            Languages,
            'In your own words',
            'अपनी भाषा में',
            'Move between Hindi and English, from a familiar verse to the meaning of a chart.',
            'श्लोक पढ़ना हो या कुंडली समझनी हो, हिंदी और अंग्रेज़ी में अपनी सुविधा से पढ़ें।',
          ],
          [
            ShieldCheck,
            'Guidance with care',
            'सम्मान के साथ मार्गदर्शन',
            'Your birth details belong to you. Explore the privacy controls and decide what you share.',
            'अपना जन्म विवरण आप सँभालते हैं। गोपनीयता के विकल्प देखें और तय करें कि क्या साझा करना है।',
          ],
        ].map(([Icon, en, h, b, bh]) => {
          const I = Icon as typeof Leaf
          return (
            <article key={String(en)}>
              <I />
              <h3>{String(hi ? h : en)}</h3>
              <p>{String(hi ? bh : b)}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
export function Questions() {
  const { hi } = useLang(),
    l = hi ? 1 : 0,
    [opened, setOpen] = useState<number | null>(null),
    reduced = useReducedMotion()
  return (
    <section id="faq" className="editorial questions">
      <div>
        <small className="kicker">
          <Octagon />
          {hi ? 'सहायता' : 'GOOD TO KNOW'}
        </small>
        <h2>{hi ? 'आपके सवाल।' : 'Your questions.'}</h2>
        <Link to="/help">
          {hi ? 'सहायता केंद्र' : 'Visit the help centre'}{' '}
          <ArrowUpRight size={15} />
        </Link>
      </div>
      <div>
        {questions.map(([q, a], i) => (
          <article key={q[0]}>
            <button
              aria-expanded={opened === i}
              onClick={() => setOpen(opened === i ? null : i)}
            >
              {q[l]}
              <Plus className={opened === i ? 'turned' : ''} />
            </button>
            <AnimatePresence initial={false}>
              {opened === i && (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: 'auto' }}
                  exit={{ height: 0 }}
                  transition={{ duration: reduced ? 0 : 0.22 }}
                  style={{ overflow: 'hidden' }}
                >
                  <p>{a[l]}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </article>
        ))}
      </div>
    </section>
  )
}
export function DownloadSection() {
  const { hi } = useLang()
  return (
    <section className="closing editorial" id="download">
      <Engraving />
      <Sparkles />
      <h2>
        {hi
          ? 'अपना दिन श्री यंत्र के साथ शुरू करें।'
          : 'Begin your day with Shree Yantra.'}
      </h2>
      <p>
        {hi
          ? 'कुंडली, पंचांग और भक्ति — आपके Android फ़ोन पर।'
          : 'Your chart, your calendar and your reading room on Android.'}
      </p>
      <Download />
      {import.meta.env.VITE_PLAY_STORE_LIVE !== 'true' && (
        <small>
          {hi ? 'Google Play पर जल्द उपलब्ध' : 'Coming to Google Play'}
        </small>
      )}
    </section>
  )
}
export function HomePage() {
  const page = useRef<HTMLElement>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    if (reduce || !page.current || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.animate(
              [
                { opacity: 0.7, transform: 'translateY(8px)' },
                { opacity: 1, transform: 'translateY(0)' },
              ],
              { duration: 350, easing: 'ease-out' },
            )
            observer.unobserve(e.target)
          }
        }
      },
      { threshold: 0.12 },
    )
    page.current
      .querySelectorAll(
        '.section-head,.journey,.tile,.reading-room,.principles article',
      )
      .forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [reduce])
  return (
    <main className="atlas" ref={page}>
      <Hero />
      <div className="royal-wrap">
        <div className="hero-rule">
          <ArrowDown />
        </div>
        <Features />
        <Bento />
        <Library />
        <Pillars />
        <Questions />
        <DownloadSection />
      </div>
    </main>
  )
}
