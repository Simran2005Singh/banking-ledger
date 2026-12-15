import ApiError from "../utils/apierror.js";

const idempotency = (req, res, next) => {
  const key = req.header("Idempotency-Key");
  if (!key || !/^[A-Za-z0-9_-]{8,64}$/.test(key)) {
    throw new ApiError(
      400,
      "Idempotency-Key header is required (8-64 characters: letters, digits, - or _)"
    );
  }
  req.idempotencyKey = key;
  next();
};

export default idempotency;