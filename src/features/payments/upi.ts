import { monthLabel } from '@/features/tankers/month';

/**
 * UPI deep link (research R3). The amount text comes from the database ("1234.56"), so the app
 * does no money maths. The note tells the admin which flat and month the money is for.
 */

/** "A-101 Nov 2026 maintenance" (UPI apps cut long notes, so the month is short). */
export function upiNote(flatNumber: string, billingMonth: string): string {
  const [name = '', year = ''] = monthLabel(billingMonth).split(' ');
  return `${flatNumber} ${name.slice(0, 3)} ${year} maintenance`;
}

export function upiLink(
  details: { upi_id: string; account_name: string },
  amountText: string,
  note: string,
): string {
  const params = [
    ['pa', details.upi_id],
    ['pn', details.account_name],
    ['am', amountText],
    ['cu', 'INR'],
    ['tn', note],
  ]
    .map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`)
    .join('&');
  return `upi://pay?${params}`;
}

export function launchUpiApp(
  url: string,
  isWeb: boolean,
  openNative: (url: string) => Promise<unknown>,
  navigateWeb: (url: string) => void,
): Promise<void> {
  if (isWeb) {
    navigateWeb(url);
    return Promise.resolve();
  }
  return openNative(url).then(() => undefined);
}
