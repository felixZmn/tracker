import Link from "next/link";
import { requireUser } from "@/src/server/auth/session";
import { listCategories } from "@/src/server/services/category-service";
import { serializeCategory } from "@/src/server/api/serialize";
import { CategorySettings } from "@/src/components/CategorySettings";

export default async function CategoriesSettingsPage() {
  const user = await requireUser();
  const categories = await listCategories(user.id);

  return (
    <div className="max-w-xl">
      <p className="mb-4 text-sm text-muted">
        <Link href="/settings" className="text-accent hover:underline">
          Settings
        </Link>{" "}
        / Categories
      </p>
      <h1 className="mb-6 font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
        Categories
      </h1>
      <CategorySettings initialCategories={categories.map(serializeCategory)} />
    </div>
  );
}
