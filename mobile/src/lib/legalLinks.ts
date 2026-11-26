import { Alert, Linking } from 'react-native';

type LegalPage = 'privacy' | 'terms' | 'delete-account';

export function openLegalPage(page: LegalPage, hi: boolean) {
  const url = `https://shreeyantraastrology.com/${page}?lang=${hi ? 'hi' : 'en'}`;
  void Linking.openURL(url).catch(() => {
    Alert.alert(hi ? 'ब्राउज़र नहीं खुला' : 'Could not open browser', url);
  });
}
