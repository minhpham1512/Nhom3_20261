import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { searchQuery } from "./search.schema.js";
import { search } from "./search.service.js";

export const searchRouter = Router();

// US23: mọi vai trò đều tìm được; kế toán nhận kết quả nhân khẩu rút gọn (xem search.service.ts).
searchRouter.get("/", requireRoles("ADMIN", "KE_TOAN", "CAN_BO_CU_DAN", "TRUONG_BQT"), async (req, res) => {
  res.json(await search(parse(searchQuery, req.query), req.user!.role));
});
