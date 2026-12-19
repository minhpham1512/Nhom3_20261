import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "./db.js";

export type AuditAction =
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "CANCEL"
  | "STATUS_CHANGE"
  | "RESET_PASSWORD";

export interface AuditLogInput {
  taiKhoanId: number | null;
  hanhDong: AuditAction;
  tenBang: string;
  banGhiId?: number | null;
  duLieuCu?: Prisma.InputJsonValue | null;
  duLieuMoi?: Prisma.InputJsonValue | null;
}

export async function recordAuditLog(
  input: AuditLogInput,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<void> {
  await tx.nhatKyThaoTac.create({
    data: {
      taiKhoanId: input.taiKhoanId,
      hanhDong: input.hanhDong,
      tenBang: input.tenBang,
      banGhiId: input.banGhiId ?? null,
      duLieuCu: input.duLieuCu ?? undefined,
      duLieuMoi: input.duLieuMoi ?? undefined,
    },
  });
}
