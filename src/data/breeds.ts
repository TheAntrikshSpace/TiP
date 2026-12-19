import type { Booking, SalonSettings } from '../types.ts';

export const SALON_WHATSAPP_NUMBER = '917738480014';
export const SALON_ADDRESS_DEFAULT =
  'Tidy Paws Luxury Pet Grooming Salon, Mira Road East, Mira-Bhayandar, Maharashtra';

export const DOG_BREEDS: string[] = [
  'Golden Retriever',
  'Labrador Retriever',
  'Cavapoo / Poodle Mix',
  'Toy / Miniature Poodle',
  'Shih Tzu',
  'Siberian Husky',
  'Pug',
  'German Shepherd',
  'Indie / Indian Pariah',
  'Beagle',
  'Pomeranian',
  'Cocker Spaniel',
  'Lhasa Apso',
  'Maltese',
  'Bichon Frise',
  'French Bulldog',
  'Dachshund',
  'Boxer',
  'Rottweiler',
  'Doberman',
  'Chow Chow',
  'Samoyed',
  'Yorkshire Terrier',
  'Corgi (Pembroke / Cardigan)',
  'Border Collie',
  'Australian Shepherd',
  'Great Dane',
  'Saint Bernard',
  'Spitz (Indian / Japanese)',
  'Mixed / Other Dog Breed',
];

export const CAT_BREEDS: string[] = [
  'Persian',
  'Maine Coon',
  'Siamese',
  'Bengal',
  'Ragdoll',
  'Domestic Shorthair',
  'Domestic Longhair',
  'British Shorthair',
  'Himalayan',
  'Scottish Fold',
  'Russian Blue',
  'Bombay Cat',
  'Abyssinian',
  'Sphynx',
  'Exotic Shorthair',
  'Indie / Mixed Cat',
];

export function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr || 0);
  if (Number.isNaN(h)) return time24;
  const period = h >= 12 ? 'AM' : 'PM';
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  void period;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsappMessage(booking: Booking, settings: SalonSettings | null): string {
  const address = settings?.salonAddress || SALON_ADDRESS_DEFAULT;
  const addonsLine = booking.addonNames.length > 0 ? ` + ${booking.addonNames.join(', ')}` : '';
  const slotLabel = `${booking.date} at ${formatTime12h(booking.timeSlot)}`;

  return (
    `TIDY PAWS PET SALON & SPA 🐾\n` +
    `Booking Confirmed | Order #${booking.referenceCode}\n\n` +
    `Hi ${booking.customerName},\n\n` +
    `Thank you for choosing Tidy Paws! We can't wait to pamper ${booking.petName} and give them a fresh, fluffy spa day. ✨\n\n` +
    `• Service: ${booking.serviceName}${addonsLine}\n` +
    `• Date & Slot: ${slotLabel}\n` +
    `• Amount: ₹${booking.totalInr.toLocaleString('en-IN')} (${booking.paymentStatus})\n\n` +
    `📍 Salon Location:\n${address}\n\n` +
    `Please arrive 5–10 mins early. Reply RESCHEDULE to change your slot or SUPPORT to chat with our team (+91 7738480014). 🐶🐱`
  );
}

export function buildWhatsappUrl(booking: Booking, settings: SalonSettings | null, toSalon = false): string {
  const target = toSalon
    ? normalizeIndianPhone(settings?.salonWhatsapp || SALON_WHATSAPP_NUMBER)
    : normalizeIndianPhone(booking.customerMobile || settings?.salonWhatsapp || SALON_WHATSAPP_NUMBER);
  const msg = encodeURIComponent(buildWhatsappMessage(booking, settings));
  return `https://wa.me/${target || SALON_WHATSAPP_NUMBER}?text=${msg}`;
}

export function buildGoogleCalendarUrl(booking: Booking, settings: SalonSettings | null, durationMins = 60): string {
  const [y, m, d] = booking.date.split('-').map(Number);
  const [hh, mm] = booking.timeSlot.split(':').map(Number);
  // Convert Asia/Kolkata (IST = UTC+05:30) to UTC for Google Calendar Z format
  const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
  const startUtcMs = Date.UTC(y, (m || 1) - 1, d || 1, hh || 10, mm || 0) - istOffsetMs;
  const mins = booking.category === 'boarding' ? 120 : durationMins;
  const endUtcMs = startUtcMs + mins * 60 * 1000;

  const fmt = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const title = encodeURIComponent(`Tidy Paws Spa: ${booking.petName} (${booking.serviceName})`);
  const addonsNote = booking.addonNames.length > 0 ? `\nAdd-ons: ${booking.addonNames.join(', ')}` : '';
  const details = encodeURIComponent(
    `Booking ID: ${booking.referenceCode}\nPet: ${booking.petName}\nPackage: ${booking.serviceName}${addonsNote}\nStylist: ${booking.groomerName}\nSalon WhatsApp: +91 7738480014`
  );
  const location = encodeURIComponent(settings?.salonAddress || SALON_ADDRESS_DEFAULT);

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${fmt(startUtcMs)}/${fmt(endUtcMs)}&details=${details}&location=${location}`;
}
