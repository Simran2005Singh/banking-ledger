import ApiError from "../utils/apierror.js";

const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const errors = result.error.issues.map((i) => ({
      field: i.path.join("."),
      message: i.message,
    }));
    throw new ApiError(400, "Validation failed", errors);
  }
  req.body = result.data; // cleaned values (trimmed, lowercased)
  next();
};

export default validate;