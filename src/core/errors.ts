/**
 * Standard forbidden error thrown when a CSRF attack is detected 
 * or tokens mismatch.
 */
export class CsrfForbiddenError extends Error {
  /** The HTTP status code indicating the error. Always 403. */
  public status: number;
  
  constructor(message = "Invalid CSRF token") {
    super(message);
    this.name = "CsrfForbiddenError";
    this.status = 403;
  }
}
