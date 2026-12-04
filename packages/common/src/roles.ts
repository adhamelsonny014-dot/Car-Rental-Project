/** The three roles. Agreed on day 1: changing them needs the whole team. */
export enum Role {
  CUSTOMER = 'customer',
  /** Branch / fleet operator, claims adjuster */
  STAFF = 'staff',
  ADMIN = 'admin',
}

/** Set by the gateway on every forwarded request. Services trust these, never a JWT. */
export const USER_ID_HEADER = 'x-user-id';
export const USER_ROLE_HEADER = 'x-user-role';
/** Shared secret proving a request came from the gateway or another service. */
export const INTERNAL_SECRET_HEADER = 'x-internal-secret';

/** Access-token payload. `sub` = the user's id (standard JWT claim). */
export interface JwtPayload {
  sub: string;
  role: Role;
  iat?: number;
  exp?: number;
}

/** What `@CurrentUser()` gives a service. */
export interface CurrentUserData {
  userId: string;
  role: Role;
}
