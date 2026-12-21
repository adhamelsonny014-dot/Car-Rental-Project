// Member 1: shapes returned by fleet-service and branches-service (through the gateway).

export type Category = 'economy' | 'compact' | 'suv' | 'luxury' | 'van';
export type VehicleStatus = 'available' | 'reserved' | 'rented' | 'maintenance' | 'out_of_service';

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  year: number;
  category: Category;
  plate: string;
  seats: number;
  transmission: 'automatic' | 'manual';
  fuel: 'petrol' | 'diesel' | 'hybrid' | 'electric';
  dailyRate: number;
  branchId: string;
  status: VehicleStatus;
  statusReason?: string;
  imageUrls: string[];
  rating?: { average: number; count: number };
}

export interface Branch {
  id: string;
  name: string;
  city: string;
  address: string;
  location: { lat: number; lng: number };
  capacity: number;
  openingHours: string;
}

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'economy', label: 'Economy' },
  { value: 'compact', label: 'Compact' },
  { value: 'suv', label: 'SUV' },
  { value: 'luxury', label: 'Luxury' },
  { value: 'van', label: 'Van' },
];

/** Label shown to customers for each status. */
export const STATUS_LABEL: Record<VehicleStatus, string> = {
  available: 'Available',
  reserved: 'Reserved',
  rented: 'Rented',
  maintenance: 'In maintenance',
  out_of_service: 'Out of service',
};

export const STATUSES: VehicleStatus[] = ['available', 'reserved', 'rented', 'maintenance', 'out_of_service'];

/** Same rules as fleet-service (vehicle-status.ts): the dashboard only offers allowed changes. */
export const NEXT_STATUSES: Record<VehicleStatus, VehicleStatus[]> = {
  available: ['reserved', 'maintenance', 'out_of_service'],
  reserved: ['rented', 'available'],
  rented: ['available', 'maintenance'],
  maintenance: ['available', 'out_of_service'],
  out_of_service: ['available'],
};

export const egp = (n: number) => `${n.toLocaleString('en-US')} EGP`;
export const categoryLabel = (c: Category) => CATEGORIES.find((x) => x.value === c)?.label ?? c;
