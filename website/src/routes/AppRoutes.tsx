import { lazy } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from '@/atelier/Shell'
import { Information } from '@/atelier/Information'
import { HomePage } from '@/pages/HomePage'

const LegalPage = lazy(() =>
  import('@/pages/LegalPage').then((m) => ({ default: m.LegalPage })),
)
const DisclaimerPage = lazy(() =>
  import('@/pages/DisclaimerPage').then((m) => ({ default: m.DisclaimerPage })),
)
const DeleteAccountPage = lazy(() =>
  import('@/pages/DeleteAccountPage').then((m) => ({
    default: m.DeleteAccountPage,
  })),
)
const NotFoundPage = lazy(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
)

const retiredTools = new Set([
  'aarti',
  'aarti-sangrah',
  'ai-astrologer',
  'audio',
  'baby-names',
  'billing-options',
  'brihat-kundli',
  'choghadiya',
  'daily-prediction',
  'daily-shloka',
  'example-kundli',
  'gita',
  'gochar',
  'hanuman-chalisa',
  'janam-patri',
  'kundli',
  'kundli-explore',
  'kundli-learn',
  'kundli-match',
  'library',
  'life-timeline',
  'manage-subscription',
  'mantra',
  'mantra-sangrah',
  'muhurat',
  'my-rashifal',
  'notifications',
  'numerology',
  'occasions',
  'onboarding',
  'panchang',
  'payment',
  'plans',
  'predictions',
  'profile',
  'ramayan',
  'ramcharitmanas',
  'rashifal',
  'remedies',
  'rigveda',
  'services',
  'sign-in',
  'stotra',
  'stotra-sangrah',
  'subscribe',
  'today-panchang',
  'transit-forecast',
  'vastu',
  'vastu-learn',
  'vedas',
  'vedic-reading',
])

function UnmatchedPage() {
  const { pathname, search } = useLocation()
  const firstSegment = pathname.toLowerCase().split('/')[1]
  if (retiredTools.has(firstSegment)) {
    return (
      <Navigate to={{ pathname: '/', search, hash: '#features' }} replace />
    )
  }
  return <NotFoundPage />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        {['/app', '/about', '/faq', '/help', '/shree-yantra'].map((path) => (
          <Route key={path} path={path} element={<Information />} />
        ))}
        {['/legal', '/privacy', '/privacy-security', '/terms'].map((path) => (
          <Route key={path} path={path} element={<LegalPage />} />
        ))}
        <Route path="/disclaimer" element={<DisclaimerPage />} />
        <Route path="/delete-account" element={<DeleteAccountPage />} />
        <Route path="*" element={<UnmatchedPage />} />
      </Route>
    </Routes>
  )
}
