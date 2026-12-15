import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "./db/index.js";
import app from "./app.js";
import "./models/index.js";

connectDB()
  .then(async () => {
    // create collections and indexes up front, so transactions never have to create them
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
    app.listen(process.env.PORT || 8000, () => {
      console.log(`Server running on port ${process.env.PORT || 8000}`);
    });
  })
  .catch((err) => console.error("Startup error:", err));