import ApiError from "../utils/apierror.js";

const validate = (schema, source = "body") => (req, res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const errors = result.error.issues.map((i) => ({
      field: i.path.join("."),
      message: i.message,
    }));
    throw new ApiError(400, "Validation failed", errors);
  }

  if (source === "body") {
    req.body = result.data;
  } else {
    // req.query can't be reassigned in newer Express, so cleaned values go here
    req.validated = { ...req.validated, [source]: result.data };
  }
  next();
};

export default validate;