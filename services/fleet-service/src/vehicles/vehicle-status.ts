/** The Vehicle status contract (docs/CS425_Work_Order.pdf). Booking (Member 2) and Maintenance (Member 4) rely on it. */
export const VEHICLE_STATUSES = ['available', 'reserved', 'rented', 'maintenance', 'out_of_service'] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];

export const CATEGORIES = ['economy', 'compact', 'suv', 'luxury', 'van'] as const;
export type Category = (typeof CATEGORIES)[number];

/** Allowed changes: from -> [to...]. Anything else is 409. */
export const TRANSITIONS: Record<VehicleStatus, VehicleStatus[]> = {
  available: ['reserved', 'maintenance', 'out_of_service'],
  reserved: ['rented', 'available'],
  rented: ['available', 'maintenance'],
  maintenance: ['available', 'out_of_service'],
  out_of_service: ['available'],
};

export const canTransition = (from: VehicleStatus, to: VehicleStatus) => TRANSITIONS[from].includes(to);

/** Every status a car may be in to move to `to` (used for an atomic, race-free update). */
export const statusesThatCanBecome = (to: VehicleStatus) => VEHICLE_STATUSES.filter((from) => canTransition(from, to));

/** A car in these states is with a customer or promised to one: it can't be deleted or moved. */
export const IN_USE: VehicleStatus[] = ['reserved', 'rented'];
