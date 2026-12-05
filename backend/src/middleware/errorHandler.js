import { AppError } from "../utils/errors.js";

export function notFound(_req, _res, next) {
  next(new AppError("Route not found.", 404));
}

export function errorHandler(err, _req, res, next) {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const message = err instanceof AppError ? err.message : "Internal server error.";
  const details = err instanceof AppError ? err.details : undefined;

  if (!(err instanceof AppError) || statusCode >= 500) {
    // Unexpected or server-side errors are otherwise completely silent —
    // the client only ever sees a generic message (correct, to avoid
    // leaking internals), but that means nothing was ever logged
    // server-side either, making production issues undiagnosable.
    console.error("[errorHandler]", err);
  }

  if (res.headersSent) {
    // A response was already sent (e.g. the request-timeout middleware
    // responded before this handler's promise settled). Writing again here
    // would throw synchronously and crash the process — delegate to
    // Express's built-in final handler, which safely just closes the
    // connection in this case.
    return next(err);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      message,
      ...(details ? { details } : {}),
    },
  });
}
