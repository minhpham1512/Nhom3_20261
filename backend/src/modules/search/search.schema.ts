import { z } from "zod";
import { pageQuery } from "../../lib/pagination.js";

export const searchQuery = z.object({
  ...pageQuery,
  q: z.string().trim().min(1, "Vui lòng nhập từ khóa tìm kiếm.").max(100, "Từ khóa tối đa 100 ký tự."),
  type: z.enum(["ALL", "HOUSEHOLD", "MEMBER"]).default("ALL"),
});

export type SearchQuery = z.infer<typeof searchQuery>;
