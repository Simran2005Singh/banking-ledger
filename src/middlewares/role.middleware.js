import ApiError from "../utils/apierror.js";

export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new ApiError(403, "You do not have permission");
  next();
};