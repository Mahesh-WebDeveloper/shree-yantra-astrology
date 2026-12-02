import { Link } from 'react-router-dom'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { useLang } from '@/i18n/LangProvider'
import { LEGAL_CONTACT } from '@/data/legal'

export function DeleteAccountPage() {
  const { hi } = useLang()
  return (
    <div className="page-shell showcase-page min-h-screen">
      <main className="mx-auto max-w-[720px] space-y-6 px-5 pb-16 pt-28 text-[var(--sy-text)]">
        <Link to="/" className="text-[var(--sy-accent)] underline">{hi ? 'होम' : 'Home'}</Link>
        <h1 className="font-playfair text-3xl font-bold">{hi ? 'श्री यंत्र एस्ट्रोलॉजी खाता हटाएँ' : 'Delete your Shree Yantra Astrology account'}</h1>
        <p>{hi ? 'अपने खाते से जुड़ा मोबाइल नंबर या ईमेल दें। सहायता टीम खाता हटाने से पहले उस पर आपसे संपर्क करके पहचान की पुष्टि करेगी। ऐप दोबारा इंस्टॉल करने की ज़रूरत नहीं है।' : 'Enter the mobile number or email linked to your account. Support will contact you there to verify ownership before deletion. You can request this after uninstalling the app.'}</p>
        <form name="account-deletion" method="POST" className="space-y-3">
          <input type="hidden" name="form-name" value="account-deletion" />
          <label hidden>Leave blank <input name="bot-field" tabIndex={-1} autoComplete="off" /></label>
          <label className="block font-semibold" htmlFor="account-contact">{hi ? 'पंजीकृत मोबाइल नंबर या ईमेल' : 'Registered mobile number or email'}</label>
          <input id="account-contact" name="account-contact" required maxLength={254} pattern="(\+?[0-9][0-9 \-]{7,18}[0-9]|[^ @]+@[^ @]+\.[^ @]+)" title={hi ? 'अपना मोबाइल नंबर या ईमेल लिखें' : 'Enter a mobile number or email address'} className="block w-full rounded-xl border px-4 py-3 text-black bg-white" />
          <button className="rounded-full bg-[var(--sy-accent)] px-6 py-3 font-semibold text-black" type="submit">{hi ? 'खाता हटाने का अनुरोध भेजें' : 'Send deletion request'}</button>
        </form>
        <section><h2 className="mb-2 text-xl font-semibold">{hi ? 'कौन सी जानकारी हटेगी?' : 'What data is deleted?'}</h2>
          <p>{hi ? 'पुष्टि के बाद खाता, प्रोफ़ाइल, जन्म विवरण, सवालों का इतिहास, सहेजी चीज़ें और अभ्यास की प्रगति हटाने का अनुरोध पूरा किया जाता है। हमारी नीति के अनुसार इसकी अवधि 30 दिन है। कानून के तहत ज़रूरी भुगतान और कर रिकॉर्ड लागू अवधि तक रखे जाते हैं।' : 'After verification, deletion covers the account, profile, birth details, question history, saved items and practice progress. Our policy provides for completion within 30 days. Payment and tax records required by law are retained for the applicable legal period.'}</p>
        </section>
        <section><h2 className="mb-2 text-xl font-semibold">{hi ? 'अगर सदस्यता चालू है' : 'If you have an active subscription'}</h2>
          <p>{hi ? 'नवीनीकरण रोकने के लिए ऐप में प्रोफ़ाइल से अपनी सदस्यता देखें खोलें। अगर ऐप हटा दिया है, तो अनुरोध की पुष्टि के समय सहायता टीम को सक्रिय ऑटोपे के बारे में बताएँ।' : 'To stop renewal, open subscription management from your app profile. If you have uninstalled the app, tell support about an active AutoPay mandate when they verify your request.'}</p>
        </section>
        <p><Link to="/privacy" className="underline">{hi ? 'गोपनीयता नीति' : 'Privacy policy'}</Link> · <a className="underline" href={`mailto:${LEGAL_CONTACT}?subject=Shree%20Yantra%20account%20deletion`}>{LEGAL_CONTACT}</a></p>
      </main>
      <SiteFooter />
    </div>
  )
}
