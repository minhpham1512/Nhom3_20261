import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { feeReportQuery } from "./reports.schema.js";
import { buildFeeReportData } from "./reports.service.js";
import { renderFeeReportPdf } from "./fee-report.pdf.js";
import { renderFeeReportXlsx } from "./fee-report.xlsx.js";
import { residentReportQuery } from "./resident-report.schema.js";
import { buildResidentReport } from "./resident-report.service.js";
import { renderTableReportXlsx } from "./resident-report.xlsx.js";

export const reportsRouter = Router();

// Mỗi định dạng: loại file trả về (Content-Type) và hàm vẽ file từ cùng một bộ số liệu.
const OUTPUT = {
  xlsx: { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", render: renderFeeReportXlsx },
  pdf: { type: "application/pdf", render: renderFeeReportPdf },
} as const;

// US26: cùng số liệu với /api/stats, kèm tiêu đề, kỳ báo cáo, ngày lập và người lập.
reportsRouter.get("/fees", requireRoles("ADMIN", "KE_TOAN", "TRUONG_BQT"), async (req, res) => {
  const q = parse(feeReportQuery, req.query);
  const data = await buildFeeReportData(q, req.user!.id);
  const out = OUTPUT[q.format];
  const buffer = await out.render(data);
  res.type(out.type).attachment(`bao-cao-thu-phi_${q.from}_${q.to}.${q.format}`).send(buffer);
});

// US12: hộ, nhân khẩu tại ngày chốt, hoặc tạm trú/tạm vắng trong khoảng thời gian; chỉ Excel.
reportsRouter.get("/residents", requireRoles("TRUONG_BQT", "ADMIN", "CAN_BO_CU_DAN"), async (req, res) => {
  const report = await buildResidentReport(parse(residentReportQuery, req.query), req.user!.id);
  const buffer = await renderTableReportXlsx(report);
  res.type(OUTPUT.xlsx.type).attachment(report.fileName).send(buffer);
});
