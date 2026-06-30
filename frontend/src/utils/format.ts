export function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatPhoneE164(phone: string): string {
  if (phone.startsWith('+')) return phone;
  return `+91${phone}`;
}
