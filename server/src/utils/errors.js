// Typed errors thrown by services; errorHandler turns them into standard JSON (HMS-05 section 4).
class AppError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}
class ValidationError extends AppError { constructor(message, errors) { super(400, message, errors); } }
class UnauthorizedError extends AppError { constructor(message = 'Unauthorized') { super(401, message); } }
class ForbiddenError extends AppError { constructor(message = 'You do not have access to this page.') { super(403, message); } }
class NotFoundError extends AppError { constructor(message = 'Not found') { super(404, message); } }
class ConflictError extends AppError { constructor(message) { super(409, message); } }

module.exports = { AppError, ValidationError, UnauthorizedError, ForbiddenError, NotFoundError, ConflictError };
