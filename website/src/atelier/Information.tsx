import { useLocation } from 'react-router-dom'
import { useLang } from '@/i18n/LangProvider'
import { Questions, DownloadSection } from '@/pages/HomePage'

const about = [
  ['About Shree Yantra', 'श्री यंत्र के बारे में'],
  [
    'A calendar for the morning, a chart for a new arrival, a verse before the day ends. Shree Yantra brings these familiar parts of Indian life together on Android.',
    'सुबह का पंचांग, नवजात शिशु की जन्म पत्रिका और शाम की आरती। श्री यंत्र इन परिचित परंपराओं को आपके Android फ़ोन पर एक जगह लाता है।',
  ],
  ['Made for family life', 'परिवार के साथ'],
  [
    'Choose a name by its opening sound, share a Patrika with the grandparents, or check the local sunrise together before a family ceremony.',
    'जन्माक्षर से नाम चुनें, दादा-दादी को पत्रिका भेजें या किसी पारिवारिक पूजा से पहले अपने शहर का सूर्योदय देखें।',
  ],
  ['A library to come back to', 'फिर लौटने के लिए एक ग्रंथालय'],
  [
    'Read at your own pace. Move between chapters, meanings and devotional listening whenever you have a quiet moment.',
    'अपनी गति से पढ़ें। जब थोड़ा समय मिले, किसी अध्याय का अर्थ समझें या अपनी पसंद की आरती सुनें।',
  ],
]
const guide = [
  ['A guide to the Shree Yantra', 'श्री यंत्र का परिचय'],
  [
    'Also called the Sri Chakra, the Shree Yantra is a sacred diagram in the Shri Vidya tradition. Its centre provides a focus for worship and contemplation.',
    'श्रीविद्या परंपरा में श्री यंत्र को श्री चक्र भी कहते हैं। पूजा और ध्यान में इसके मध्य बिंदु पर मन स्थिर किया जाता है।',
  ],
  ['From the border to the bindu', 'परिधि से बिंदु तक'],
  [
    'Nine interlocking triangles surround the central bindu. Lotus petals and an outer enclosure frame the diagram. Follow the pattern inward slowly to see how the shapes fit together.',
    'मध्य बिंदु के चारों ओर नौ त्रिकोण एक-दूसरे में गुंथे होते हैं। कमल की पंखुड़ियाँ और बाहरी घेरा इन्हें घेरे रहते हैं। किनारे से भीतर की ओर देखने पर यह रचना धीरे-धीरे खुलती है।',
  ],
  ['At home', 'घर की परंपरा में'],
  [
    'Families often keep the yantra in a clean place of worship. If your family follows a particular practice, ask an elder or your teacher about its placement and worship.',
    'अनेक परिवार श्री यंत्र को घर के स्वच्छ पूजा-स्थान में रखते हैं। स्थापना और पूजा की अपनी कुल-परंपरा जानने के लिए परिवार के बड़े या अपने गुरु से पूछें।',
  ],
]
const help = [
  ['Help centre', 'सहायता केंद्र'],
  [
    'For help with an account, subscription or report, open Help in the app or write to our support team. Include the screen name and what happened.',
    'खाते, सदस्यता या रिपोर्ट में मदद चाहिए तो ऐप में सहायता खोलें या हमें ईमेल करें। स्क्रीन का नाम और क्या परेशानी आई, इतना बताना काफ़ी है।',
  ],
  ['Birth details and readings', 'जन्म विवरण और राशिफल'],
  [
    'Check your date, time and birthplace in Profile before opening a personal reading. For a city calendar, choose the city directly in Panchang.',
    'व्यक्तिगत राशिफल खोलने से पहले प्रोफ़ाइल में जन्म की तारीख, समय और स्थान देख लें। पंचांग के लिए आप सीधे शहर चुन सकते हैं।',
  ],
  ['Contact support', 'सहायता से संपर्क करें'],
  [
    'Please keep passwords, payment PINs and one-time codes private.',
    'पासवर्ड, पेमेंट पिन और ओटीपी अपने पास ही रखें।',
  ],
]
export function Information() {
  const { pathname } = useLocation(),
    { hi } = useLang(),
    l = hi ? 1 : 0
  if (pathname === '/faq')
    return (
      <main className="royal-wrap sub-section">
        <Questions />
      </main>
    )
  if (pathname === '/app')
    return (
      <main className="royal-wrap">
        <DownloadSection />
      </main>
    )
  const items =
    pathname === '/about' ? about : pathname === '/help' ? help : guide
  return (
    <main className="info-page">
      <h1>{items[0][l]}</h1>
      <p>{items[1][l]}</p>
      <h2>{items[2][l]}</h2>
      <p>{items[3][l]}</p>
      <h2>{items[4][l]}</h2>
      <p>{items[5][l]}</p>
      {pathname === '/help' && (
        <a href="mailto:shreeyantraapp@gmail.com">shreeyantraapp@gmail.com</a>
      )}
    </main>
  )
}
