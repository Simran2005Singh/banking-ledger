import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../db/index.js";
import { runIntegrityChecks } from "../services/integrity.service.js";

await connectDB();
const report = await runIntegrityChecks();
console.log(JSON.stringify(report, null, 2));
await mongoose.disconnect();
process.exit(report.ok ? 0 : 1);