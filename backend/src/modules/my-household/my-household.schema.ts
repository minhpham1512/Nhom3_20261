import { z } from "zod";
import { boolQuery } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";

// Không nhận householdId: hộ luôn lấy từ tài khoản đang đăng nhập.
export const myDuesQuery = z.object({
  outstandingOnly: boolQuery.default("false"),
  ...pageQuery,
});

export const myReceiptsQuery = z.object({ ...pageQuery });
