import { useEffect, useState, Suspense } from 'react'
import { Outlet, Link, useLocation } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpRight, Menu, X, Play } from 'lucide-react'
import { useLang } from '@/i18n/LangProvider'
import { PLAY_STORE_URL } from '@/lib/seo/config'
import { trackEvent } from '@/components/seo/GoogleAnalytics'
import './royal.css'

const published = import.meta.env.VITE_PLAY_STORE_LIVE === 'true'
export function Download({
  mini = false,
  storeBadge = false,
}: {
  mini?: boolean
  storeBadge?: boolean
}) {
  const { hi } = useLang()
  return (
    <a
      className={mini ? 'nav-download' : 'gold-action'}
      onClick={() => {
        if (published)
          trackEvent('app_download_click', {
            source: mini ? 'navigation' : storeBadge ? 'hero' : 'footer',
            platform: 'play_store',
          })
      }}
      href={
        published
          ? PLAY_STORE_URL
          : mini || storeBadge
            ? '/#download'
            : 'mailto:shreeyantraapp@gmail.com?subject=Android%20app%20access'
      }
    >
      {mini ? <ArrowDownToLine /> : <Play fill="currentColor" />}
      {mini ? (
        hi ? (
          'ऐप पाएँ'
        ) : (
          'Get the app'
        )
      ) : published ? (
        hi ? (
          'Google Play से डाउनलोड करें'
        ) : (
          'Get it on Google Play'
        )
      ) : storeBadge ? (
        <span className="store-copy">
          <small>{hi ? 'जल्द उपलब्ध' : 'COMING SOON'}</small>Google Play
        </span>
      ) : hi ? (
        'Android ऐप के लिए संपर्क करें'
      ) : (
        'Request Android access'
      )}
      {!mini && <ArrowUpRight />}
    </a>
  )
}
function Brand() {
  return (
    <Link to="/" className="royal-brand">
      <img width="36" height="36" src="/atelier/emblem.webp" alt="" />
      <span>
        Shree Yantra<small>ASTROLOGY</small>
      </span>
    </Link>
  )
}
const nav = [
  ['features', 'Features', 'सुविधाएँ'],
  ['library', 'Library', 'ग्रंथालय'],
  ['faq', 'FAQ', 'सवाल-जवाब'],
]
const links = [
  ['/about', 'About us', 'हमारे बारे में'],
  ['/help', 'Help centre', 'सहायता'],
  ['/shree-yantra', 'Shree Yantra guide', 'श्री यंत्र परिचय'],
  ['/faq', 'FAQ', 'सवाल-जवाब'],
  ['/privacy', 'Privacy', 'गोपनीयता'],
  ['/terms', 'Terms', 'सेवा की शर्तें'],
  ['/disclaimer', 'Disclaimer', 'अस्वीकरण'],
  ['/delete-account', 'Delete account', 'खाता हटाएँ'],
]
export function Layout() {
  const { hi, setLang } = useLang(),
    { pathname, hash, key } = useLocation()
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    setMenu(false)
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      return
    }
    const go = () => {
      const target = document.getElementById(hash.slice(1))
      if (target) target.scrollIntoView()
      return !!target
    }
    if (go()) return
    const observer = new MutationObserver(() => {
      if (go()) observer.disconnect()
    })
    observer.observe(document.body, { subtree: true, childList: true })
    return () => observer.disconnect()
  }, [key, hash, pathname])
  return (
    <div className="royal-site">
      <a className="skip-link" href="#page-body">
        {hi ? 'सामग्री पर जाएँ' : 'Skip to content'}
      </a>
      <header className="royal-nav">
        <div className="royal-wrap nav-inner">
          <Brand />
          <nav
            className={menu ? 'main-links visible' : 'main-links'}
            aria-label={hi ? 'मुख्य मेन्यू' : 'Main navigation'}
          >
            {nav.map(([id, en, h]) => (
              <Link onClick={() => setMenu(false)} key={id} to={'/#' + id}>
                {hi ? h : en}
              </Link>
            ))}
          </nav>
          <div className="nav-actions">
            <button
              className="lang-switch"
              onClick={() => setLang(hi ? 'en' : 'hi')}
              aria-label={hi ? 'Read in English' : 'हिंदी में पढ़ें'}
            >
              <span className={!hi ? 'on' : ''}>EN</span>
              <i>/</i>
              <span className={hi ? 'on' : ''}>हिं</span>
            </button>
            <Download mini />
            <button
              className="hamburger"
              aria-label={hi ? 'मेन्यू' : 'Menu'}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <div id="page-body">
        <Suspense
          fallback={
            <div className="editorial" role="status">
              {hi ? 'पृष्ठ खुल रहा है…' : 'Opening page…'}
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </div>
      <footer className="royal-foot">
        <div className="royal-wrap">
          <div className="foot-row">
            <Brand />
            <div className="foot-links">
              {links.map(([url, en, h]) => (
                <Link to={url} key={url}>
                  {hi ? h : en}
                </Link>
              ))}
            </div>
          </div>
          <div className="foot-line">
            <span>© {new Date().getFullYear()} Shree Yantra Astrology</span>
            <span>
              ✧　
              {hi
                ? 'भारत में श्रद्धा से निर्मित'
                : 'Made with devotion in India'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
