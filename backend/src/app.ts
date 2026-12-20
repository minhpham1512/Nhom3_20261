import express from "express";
import { authenticate } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { auditLogsRouter } from "./modules/audit-logs/audit-logs.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { meRouter } from "./modules/auth/me.routes.js";
import { campaignsRouter } from "./modules/campaigns/campaigns.routes.js";
import { contributionsRouter } from "./modules/contributions/contributions.routes.js";
import { myHouseholdRouter } from "./modules/my-household/my-household.routes.js";
import { importsRouter } from "./modules/imports/imports.routes.js";
import { duesRouter } from "./modules/dues/dues.routes.js";
import { householdsRouter, membersRouter } from "./modules/households/households.routes.js";
import { searchRouter } from "./modules/search/search.routes.js";
import { feesRouter } from "./modules/fees/fees.routes.js";
import { householdReceiptsRouter, receiptsRouter } from "./modules/receipts/receipts.routes.js";
import { debtsRouter } from "./modules/debts/debts.routes.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { memberEventsRouter, residenceRecordsRouter } from "./modules/residency/residency.routes.js";
import { statsRouter } from "./modules/stats/stats.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { utilityChargesRouter } from "./modules/utilities/utilities.routes.js";
import { vehiclesRouter } from "./modules/vehicles/vehicles.routes.js";

export const app = express();

const allowedOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";

// CORS chỉ cho phép đúng origin của frontend kèm credentials (doc/swagger.yaml)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin === allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,X-Dev-Role,X-Dev-User-Id");
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// /api/auth/login công khai; /api/auth/logout gắn authenticate riêng trong authRouter
app.use("/api/auth", authRouter);

// Các route bên dưới đều bắt buộc xác thực phiên (cookie bluemoon.sid)
app.use("/api", authenticate);
app.use("/api/me", meRouter);
app.use("/api/my-household", myHouseholdRouter);
app.use("/api/users", usersRouter);
app.use("/api/imports", importsRouter);
app.use("/api/audit-logs", auditLogsRouter);
app.use("/api/fees", feesRouter);
app.use("/api/contribution-campaigns", campaignsRouter);
app.use("/api/contributions", contributionsRouter);
app.use("/api/households", householdsRouter);
app.use("/api/households", householdReceiptsRouter);
app.use("/api/search", searchRouter);
app.use("/api/members", membersRouter);
app.use("/api/dues", duesRouter);
app.use("/api/receipts", receiptsRouter);
app.use("/api/debts", debtsRouter);
app.use("/api/members", memberEventsRouter);
app.use("/api/residence-records", residenceRecordsRouter);
app.use("/api/stats", statsRouter);
app.use("/api/reports", reportsRouter);
app.use("/api/vehicles", vehiclesRouter);
app.use("/api/utility-charges", utilityChargesRouter);

app.use(notFoundHandler);
app.use(errorHandler);
