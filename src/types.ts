export type UserRole = 'ADMIN' | 'CLIENT';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  notifyEmail: boolean;
  notifyInApp: boolean;
}

export type ThemeMode = 'light' | 'dark';

export interface AuthStatus {
  adminConfigured: boolean;
  requiresFirstRunClaim: boolean;
  envPasscodeActive: boolean;
  demoAdminAvailable?: boolean;
}

export interface ServicePricingItem {
  code: string;
  label: string;
  carPricePaise: number;
  bikePricePaise: number;
  durationMins: number;
}

export interface PublicOverview {
  pricing: ServicePricingItem[];
  businessHours: string;
  stats: {
    completedServices: number;
    activeSpecialists: number;
    avgRating: number;
    reviewCount: number;
  };
  sampleTokens: Array<{
    token: string;
    brand: string;
    model: string;
    vehicleType: 'CAR' | 'BIKE';
    status: string;
  }>;
  reviews: Array<{
    id: number;
    customer_name: string;
    rating: number;
    comments: string;
    created_at: string;
    vehicle_type: 'CAR' | 'BIKE';
    brand: string;
    model: string;
  }>;
}

export interface PublicTrackingData {
  trackingToken: string;
  maskedRegistration: string;
  vehicleType: 'CAR' | 'BIKE';
  vehicleDisplay: string;
  serviceType: string;
  serviceLabel: string;
  appointmentDate: string;
  status: 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  specialistBay: string;
  inspection: {
    conditionStatus: 'EXCELLENT' | 'GOOD' | 'ATTENTION_NEEDED' | 'CRITICAL';
    summaryNotes: string;
    checklist: Record<string, string>;
    photos: string[];
    inspectionDate: string;
  } | null;
}

export interface Vehicle {
  registrationNumber: string;
  vehicleType: 'CAR' | 'BIKE';
  brand: string;
  model: string;
  year: number;
  ownerName: string;
  ownerPhone: string;
  ownerUserId: number | null;
  baseServiceCostPaise: number;
  createdAt?: string;
}

export interface Mechanic {
  id: number;
  name: string;
  phone: string;
  specialization: string;
  available: boolean;
  activeJobs: number;
  completedJobs: number;
}

export interface ServiceBooking {
  id: number;
  registrationNumber: string;
  vehicleType: 'CAR' | 'BIKE';
  vehicleDisplay: string;
  ownerName: string;
  ownerPhone: string;
  serviceType: string;
  serviceLabel: string;
  appointmentDate: string;
  status: 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  assignedMechanicId: number | null;
  mechanicName: string | null;
  mechanicSpecialization: string | null;
  estimatedCostPaise: number;
  notes: string;
  trackingToken: string;
  createdAt: string;
}

export interface SparePart {
  id: number;
  partName: string;
  partNumber: string;
  category: string;
  quantity: number;
  pricePaise: number;
  minimumStock: number;
  isLowStock: boolean;
  updatedAt: string;
}

export interface PartUsage {
  id: number;
  part_id: number;
  booking_id: number | null;
  quantity_used: number;
  unit_price_paise: number;
  note: string;
  created_at: string;
  part_name: string;
  part_number: string;
  registration_number: string | null;
}

export interface Inspection {
  id: number;
  registrationNumber: string;
  bookingId: number | null;
  vehicleType: 'CAR' | 'BIKE';
  vehicleDisplay: string;
  ownerName: string;
  inspectionNotes: string;
  conditionStatus: 'EXCELLENT' | 'GOOD' | 'ATTENTION_NEEDED' | 'CRITICAL';
  checklist: Record<string, 'PASS' | 'ATTENTION' | 'REPLACE'>;
  photos: string[];
  inspectorName: string;
  inspectionDate: string;
}

export interface ServiceRecord {
  id: number;
  bookingId: number | null;
  registrationNumber: string;
  vehicleType: 'CAR' | 'BIKE';
  vehicleDisplay: string;
  ownerName: string;
  mechanicId: number | null;
  mechanicName: string;
  workPerformed: string;
  laborPaise: number;
  partsPaise: number;
  status: 'OPEN' | 'COMPLETED';
  invoiceId: number | null;
  completedAt: string;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  serviceRecordId: number | null;
  registrationNumber: string;
  vehicleType: 'CAR' | 'BIKE';
  vehicleDisplay: string;
  customerName: string;
  workPerformed: string;
  laborPaise: number;
  partsPaise: number;
  taxPaise: number;
  totalPaise: number;
  paymentStatus: 'UNPAID' | 'PAID';
  paymentMethod: string;
  paidAt: string | null;
  createdAt: string;
}

export interface MaintenanceReminder {
  id: number;
  registrationNumber: string;
  vehicleType: 'CAR' | 'BIKE';
  vehicleDisplay: string;
  ownerName: string;
  serviceType: string;
  serviceLabel: string;
  dueDate: string;
  dueMileage: number;
  status: 'UPCOMING' | 'SENT' | 'COMPLETED';
  notes: string;
}

export interface FeedbackItem {
  id: number;
  customerName: string;
  registrationNumber: string;
  vehicleType: 'CAR' | 'BIKE';
  vehicleDisplay: string;
  bookingId: number | null;
  rating: number;
  comments: string;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  recipient: string;
  channel: 'IN_APP' | 'EMAIL';
  title: string;
  message: string;
  deliveryStatus: string;
  readStatus: boolean;
  createdAt: string;
}

export interface AnalyticsData {
  kpis: {
    paidRevenuePaise: number;
    unpaidBalancePaise: number;
    activeBookings: number;
    pendingBookings: number;
    completedJobs: number;
    totalVehicles: number;
    carCount: number;
    bikeCount: number;
    lowStockCount: number;
    avgRating: number;
  };
  monthlyRevenue: Array<{
    month: string;
    revenueRupees: number;
    billedRupees: number;
    invoiceCount: number;
  }>;
  serviceBreakdown: Array<{
    serviceType: string;
    label: string;
    count: number;
  }>;
  mechanicWorkload: Array<{
    id: number;
    name: string;
    specialization: string;
    available: number;
    activeJobs: number;
    completedJobs: number;
  }>;
  lowStockParts: Array<{
    id: number;
    partName: string;
    partNumber: string;
    quantity: number;
    minimumStock: number;
  }>;
}
