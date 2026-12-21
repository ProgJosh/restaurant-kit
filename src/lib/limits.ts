// A simple limit per mobile number on the public forms, on top of the Turnstile check. Messages are shown to the customer as they are.
export const MAX_OPEN_ORDERS = 3; // orders not yet done or cancelled
export const OPEN_FOR = 12 * 3600; // an order still open after this long was forgotten by staff, so it stops counting
export const MAX_BOOKINGS = 3; // table requests made from one number
export const BOOKINGS_WITHIN = 24 * 3600;

export const orderLimit = (open: number) =>
  open >= MAX_OPEN_ORDERS ? `You already have ${open} orders open from this number. Please wait for one to finish, or call the branch.` : null;

export const bookingLimit = (made: number) =>
  made >= MAX_BOOKINGS ? `You have asked for ${made} tables from this number in the last day. Please call the branch to book more.` : null;
