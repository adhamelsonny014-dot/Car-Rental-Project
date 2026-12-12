export const BOOKING_STATUSES = ['pending', 'confirmed', 'ready', 'active', 'completed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

// Allowed state transitions defined in the shared team contract.
export const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['ready', 'cancelled'],
  ready: ['active', 'cancelled'],
  active: ['completed'],
  completed: [],
  cancelled: [],
};

// Human-readable messages sent over the live SSE status tracker.
export const STATUS_MESSAGES: Record<BookingStatus, string> = {
  pending: 'Booking created, awaiting deposit payment',
  confirmed: 'Payment captured, booking confirmed',
  ready: 'Car is ready at the bay for pickup',
  active: 'Trip is active, car has been picked up',
  completed: 'Trip completed, car returned',
  cancelled: 'Booking cancelled',
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return BOOKING_TRANSITIONS[from].includes(to);
}

export function statusesThatCanBecome(to: BookingStatus): BookingStatus[] {
  return BOOKING_STATUSES.filter((s) => BOOKING_TRANSITIONS[s].includes(to));
}

export function isTerminalStatus(status: BookingStatus): boolean {
  return status === 'completed' || status === 'cancelled';
}
