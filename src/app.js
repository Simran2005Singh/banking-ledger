import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import errorHandler from "./middlewares/error.middleware.js";
import ApiResponse from "./utils/apiresponse.js";

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(cookieParser());

app.get("/api/v1/health", (req, res) => {
  res.status(200).json(new ApiResponse(200, { status: "ok" }, "Server is running"));
});

// routes will be mounted here later (auth, accounts, transactions)

app.use(errorHandler); // must be last

export default app;