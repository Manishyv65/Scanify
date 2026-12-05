import { AppError } from "../utils/errors.js";

export const validateBody = (schema) => (req, _res, next) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return next(new AppError("Invalid request body.", 400, parsed.error.flatten()));
  }
  req.validatedBody = parsed.data;
  return next();
};

export const validateQuery = (schema) => (req, _res, next) => {
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) {
    return next(new AppError("Invalid query params.", 400, parsed.error.flatten()));
  }
  req.validatedQuery = parsed.data;
  return next();
};

export const validateParams = (schema) => (req, _res, next) => {
  const parsed = schema.safeParse(req.params);
  if (!parsed.success) {
    return next(new AppError("Invalid route params.", 400, parsed.error.flatten()));
  }
  req.validatedParams = parsed.data;
  return next();
};
