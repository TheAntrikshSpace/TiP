export type UserRole = 'customer' | 'reception' | 'owner';
export type PetSpecies = 'dog' | 'cat' | 'other';
export type ServiceCategory = 'grooming' | 'boarding';
export type BookingStatus =
  | 'confirmed'
  | 'checked_in'
  | 'in_grooming'
  | 'ready_for_pickup'
  | 'completed'
  | 'cancelled';
export type PaymentMethod = 'salon' | 'upi' | 'card';

export interface User {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  mobile: string;
  role: UserRole;
  staffId?: string;
  hasPassword?: boolean;
  googleConnected?: boolean;
  marketingOptIn?: boolean;
}

export interface Pet {
  id: number;
  ownerId: number;
  name: string;
  species: PetSpecies;
  breed: string;
  weightKg: string;
  age: string;
  notes: string;
  vaccineStatus: string;
  createdAt: string;
}

export interface ServicePackage {
  id: number;
  category: ServiceCategory;
  petType: 'dog' | 'cat' | 'other' | 'all';
  name: string;
  description: string;
  durationMins: number;
  priceInr: number;
  inclusions: string[];
  active: boolean;
}

export interface SpaAddon {
  id: number;
  name: string;
  description: string;
  priceInr: number;
  active: boolean;
}

export interface Groomer {
  id: number;
  name: string;
  specialty: string;
  active: boolean;
}

export interface SlotAvailability {
  timeSlot: string;
  capacity: number;
  bookedCount: number;
  remaining: number;
  blocked: boolean;
}

export interface Booking {
  id: number;
  referenceCode: string;
  customerId: number | null;
  petId: number | null;
  serviceId: number;
  serviceName: string;
  category: ServiceCategory;
  addonNames: string[];
  groomerName: string;
  date: string;
  timeSlot: string;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  totalInr: number;
  notes: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  petName: string;
  petSpecies: PetSpecies;
  petBreed: string;
  petWeight: string;
  petAge: string;
  createdAt: string;
}

export interface InstagramReel {
  id: string;
  url: string;
  videoUrl?: string;
  title: string;
  petTag: string;
  coverImage: string;
}

export interface IntegrationSettings {
  payment: {
    paytm: { enabled: boolean; merchantId: string; merchantKeySet: boolean };
    phonepe: { enabled: boolean; merchantId: string; saltKeySet: boolean };
    razorpay: { enabled: boolean; keyId: string; keySecretSet: boolean };
  };
  whatsapp: {
    mode: 'standby' | 'partner' | 'meta_cloud';
    senderNumber: string;
    partnerEndpoint: string;
    partnerApiKeySet: boolean;
    partnerTemplateName: string;
    phoneNumberId: string;
    businessAccountId: string;
    accessTokenSet: boolean;
    graphApiVersion: string;
    bookingTemplateName: string;
    petReadyTemplateName: string;
    broadcastTemplateName: string;
  };
  authEmail: {
    googleEnabled: boolean;
    googleClientId: string;
    googleClientSecretSet: boolean;
    emailProvider: 'standby' | 'gmail_smtp' | 'resend' | 'brevo';
    emailUser: string;
    emailApiKeySet: boolean;
  };
  instagram: {
    graphEnabled: boolean;
    igUserId: string;
    igAccessTokenSet: boolean;
  };
}

export interface SalonSettings {
  openHour: string;
  closeHour: string;
  defaultSlotCapacity: number;
  salonAddress: string;
  salonMapUrl: string;
  salonWhatsapp: string;
  instagramUrl: string;
  reels: InstagramReel[];
  onlinePaymentActive?: boolean;
  whatsappMode?: 'standby' | 'partner' | 'meta_cloud';
  googleLoginActive?: boolean;
}

export interface StaffStatus {
  ownerConfigured: boolean;
  receptionConfigured: boolean;
  envOwner: boolean;
  envReception: boolean;
}

export interface ConsentAuditLog {
  id: number;
  customerId: number | null;
  customerName: string;
  customerEmail: string;
  bookingId: number;
  referenceCode: string;
  acceptedTimestampIst: string;
  termsVersion: string;
  ipAddress: string;
  deviceInfo: string;
  photoConsent: boolean;
  marketingOptIn: boolean;
  checkboxState: boolean;
}

export interface CustomerDirectoryItem {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  marketingOptIn: boolean;
  petNames: string;
  petBreeds: string;
}
