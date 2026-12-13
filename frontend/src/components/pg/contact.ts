import { Linking, Share } from 'react-native';
import Toast from 'react-native-toast-message';

export function callNumber(phone: string) {
  void Linking.openURL(`tel:${phone}`).catch(() =>
    Toast.show({ type: 'error', text1: "Couldn't start a call", text2: phone }),
  );
}

export function openWhatsApp(phone: string, message: string) {
  const digits = phone.replace(/\D/g, '');
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  void Linking.openURL(`https://wa.me/${withCountry}?text=${encodeURIComponent(message)}`).catch(() =>
    Toast.show({ type: 'error', text1: "Couldn't open WhatsApp" }),
  );
}

export function openDirections(latitude: number, longitude: number) {
  void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`);
}

export async function sharePg(pgId: string, pgName: string) {
  const url = `https://findmypg.com/pg/${pgId}`;
  try {
    await Share.share({ title: pgName, message: `${pgName} on FindMyPG: ${url}`, url });
  } catch {
    Toast.show({ type: 'info', text1: 'Sharing is not available here', text2: url });
  }
}
