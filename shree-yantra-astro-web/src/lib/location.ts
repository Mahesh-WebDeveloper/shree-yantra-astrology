import { getApiBase } from './api'

/** Default panchang location — same fallback as mobile WelcomeScreen */
export const DEFAULT_PANCHANG = {
  place: 'Jaipur',
  lat: 26.9124,
  lng: 75.7873,
  tz: '+05:30',
} as const

export async function resolveUserLocation(): Promise<{
  place: string
  lat?: number
  lng?: number
  city: string
  fromGps: boolean
}> {
  const fallback = {
    place: DEFAULT_PANCHANG.place,
    lat: DEFAULT_PANCHANG.lat,
    lng: DEFAULT_PANCHANG.lng,
    city: DEFAULT_PANCHANG.place,
    fromGps: false,
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return fallback
  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 600_000,
      })
    })
    return {
      place: '',
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      city: 'Your location',
      fromGps: true,
    }
  } catch {
    return fallback
  }
}

export function greetingForHour(h: number, hi: boolean): string {
  if (h < 5) return hi ? 'शुभ रात्रि' : 'Good night'
  if (h < 12) return hi ? 'सुप्रभात' : 'Good morning'
  if (h < 17) return hi ? 'नमस्ते' : 'Good afternoon'
  if (h < 21) return hi ? 'शुभ संध्या' : 'Good evening'
  return hi ? 'शुभ रात्रि' : 'Good night'
}

const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MON_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर']

const citiesInHindi = new Map([
  ['your location', 'आपकी जगह'], ['jodhpur', 'जोधपुर'], ['jaipur', 'जयपुर'], ['udaipur', 'उदयपुर'],
  ['ajmer', 'अजमेर'], ['bikaner', 'बीकानेर'], ['kota', 'कोटा'],
  ['alwar', 'अलवर'], ['jaisalmer', 'जैसलमेर'], ['pali', 'पाली'],
  ['delhi', 'दिल्ली'], ['new delhi', 'नई दिल्ली'], ['noida', 'नोएडा'],
  ['gurgaon', 'गुरुग्राम'], ['gurugram', 'गुरुग्राम'], ['faridabad', 'फ़रीदाबाद'],
  ['mumbai', 'मुंबई'], ['navi mumbai', 'नवी मुंबई'], ['pune', 'पुणे'],
  ['ahmedabad', 'अहमदाबाद'], ['surat', 'सूरत'], ['vadodara', 'वडोदरा'],
  ['rajkot', 'राजकोट'], ['indore', 'इंदौर'], ['bhopal', 'भोपाल'],
  ['lucknow', 'लखनऊ'], ['kanpur', 'कानपुर'], ['agra', 'आगरा'],
  ['varanasi', 'वाराणसी'], ['prayagraj', 'प्रयागराज'], ['meerut', 'मेरठ'],
  ['chandigarh', 'चंडीगढ़'], ['amritsar', 'अमृतसर'], ['ludhiana', 'लुधियाना'],
  ['dehradun', 'देहरादून'], ['haridwar', 'हरिद्वार'], ['shimla', 'शिमला'],
  ['patna', 'पटना'], ['ranchi', 'राँची'], ['raipur', 'रायपुर'],
  ['kolkata', 'कोलकाता'], ['bhubaneswar', 'भुवनेश्वर'], ['guwahati', 'गुवाहाटी'],
  ['bengaluru', 'बेंगलुरु'], ['bangalore', 'बेंगलुरु'], ['hyderabad', 'हैदराबाद'],
  ['chennai', 'चेन्नई'], ['kochi', 'कोच्चि'], ['thiruvananthapuram', 'तिरुवनंतपुरम'],
]);

export function panchangCityInHindi(place: string): string {
  const city = place.split(',')[0].trim();
  return citiesInHindi.get(city.toLowerCase()) || city;
}

export function todayLabel(hi: boolean): string {
  const d = new Date()
  const mon = hi ? MON_HI[d.getMonth()] : MON_EN[d.getMonth()]
  const today = hi ? 'आज' : 'Today'
  return `${today}, ${d.getDate()} ${mon} ${d.getFullYear()}`
}

export function angaEndLabel(e: { hm: string; nextDay: boolean } | undefined, hi: boolean): string {
  if (!e) return ''
  if (hi) return `${e.hm}${e.nextDay ? ' (अगले दिन)' : ''} तक`
  return `till ${e.hm}${e.nextDay ? ' (next day)' : ''}`
}

export function mediaUrl(path?: string | null): string | null {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  return getApiBase() ? `${getApiBase()}${path}` : path
}
