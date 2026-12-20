import { prisma } from "../../lib/db.js";
import { AppError } from "../../lib/errors.js";
import { RESIDING_STATUSES, getHousehold } from "../households/households.service.js";
import { listVehicles } from "../vehicles/vehicles.service.js";

const MAX_VEHICLES = 100;

/** Hộ gắn với tài khoản cư dân đang đăng nhập. Đây là nơi duy nhất quyết định cư dân xem được hộ nào. */
export async function householdIdOf(userId: number | null): Promise<number> {
  const account = userId
    ? await prisma.taiKhoan.findUnique({ where: { id: userId }, select: { hoGiaDinhId: true } })
    : null;
  if (!account?.hoGiaDinhId) {
    throw new AppError(403, "FORBIDDEN", "Tài khoản chưa được gắn với hộ nào. Vui lòng liên hệ Ban quản trị.");
  }
  return account.hoGiaDinhId;
}

/** Thông tin hộ, người đang ở và xe đang gửi. Không trả CCCD và ngày sinh của các thành viên. */
export async function getMyHousehold(householdId: number) {
  const [household, vehicles] = await Promise.all([
    getHousehold(householdId, "CU_DAN"),
    listVehicles({ householdId, active: true, page: 1, pageSize: MAX_VEHICLES }),
  ]);
  const members = "members" in household ? household.members : [];
  return {
    id: household.id,
    apartmentCode: household.apartmentCode,
    areaM2: household.areaM2,
    headOfHouseholdName: household.headOfHouseholdName ?? null,
    moveInDate: household.moveInDate,
    status: household.status,
    members: members
      .filter((m) => RESIDING_STATUSES.includes(m.status))
      .map((m) => ({
        id: m.id,
        fullName: m.fullName,
        relationshipToHead: m.relationshipToHead,
        isHouseholdHead: m.isHouseholdHead,
        status: m.status,
      })),
    vehicles: vehicles.items,
  };
}
