import type { User } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { CurrencyCodeSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";

export async function setUserCurrency(
  userId: string,
  currencyRaw: string,
): Promise<User> {
  const parsed = CurrencyCodeSchema.safeParse(currencyRaw);
  if (!parsed.success) {
    throw new ServiceError("validation_error", "Invalid currency code");
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.currencyLocked) {
    throw new ServiceError(
      "conflict",
      "Currency is locked after the first personal transaction",
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: { currency: parsed.data },
    });

    // Keep existing accounts in sync when currency changes pre-lock.
    await tx.account.updateMany({
      where: { userId },
      data: { currency: parsed.data },
    });

    return updated;
  });
}
