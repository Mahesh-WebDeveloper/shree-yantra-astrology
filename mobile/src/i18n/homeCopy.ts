const previousHindiDefaults = new Map([
  ['greeting', 'स्वागत है'],
  ['sectionTitle', 'प्रीमियम सुविधाएँ देखें'],
  ['featureKundliTitle', 'कुंडली / जन्म कुंडली'],
  ['featureKundliDesc', 'अपनी विस्तृत जन्म कुंडली और ग्रहों की स्थिति देखें'],
  ['featureAiTitle', 'ज्योतिषी से प्रश्न पूछें'],
  ['featureAiDesc', 'अपनी कुंडली और सटीक ग्रह डेटा के आधार पर प्रश्न पूछें'],
]);

// Older servers and the offline CMS cache can still return these defaults.
export function homeHindiCopy(key: string, value: string, fallback: string): string {
  const previous = previousHindiDefaults.get(key);
  return previous && (value.trim() === previous ||
    (key === 'featureAiDesc' && value.trim() === `नमस्ते! ${previous}`))
    ? fallback
    : value;
}

const citiesInHindi = new Map([
  ['jodhpur', 'जोधपुर'], ['jaipur', 'जयपुर'], ['udaipur', 'उदयपुर'],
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
