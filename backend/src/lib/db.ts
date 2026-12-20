import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";

// Prisma 7 cần driver adapter để nối thẳng vào PostgreSQL.
// Adapter đọc/ghi TIMESTAMPTZ theo giờ UTC nhưng không gửi kèm múi giờ, nên phiên kết nối phải là UTC:
// PostgreSQL cài thẳng trên Windows mặc định theo giờ máy (+7), thiếu dòng này thì giờ bị lệch 7 tiếng.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, options: "-c timezone=UTC" });
export const prisma = new PrismaClient({ adapter });
