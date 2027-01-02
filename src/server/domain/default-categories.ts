import type { CategoryKind } from "@/src/generated/prisma/client";

export type StarterCategoryDef = {
  name: string;
  kind: CategoryKind;
  helpText: string;
};

/**
 * Personal starter catalog (FR-003 / FR-003a). Seeded once per user via ensureStarterCategories.
 */
export const STARTER_CATEGORIES: readonly StarterCategoryDef[] = [
  {
    name: "Salary",
    kind: "income",
    helpText: "Regular employment or payroll pay from your main job.",
  },
  {
    name: "Side income",
    kind: "income",
    helpText: "Freelance work, gigs, and other secondary jobs.",
  },
  {
    name: "Investments",
    kind: "income",
    helpText: "Dividends, interest, and other investment payouts.",
  },
  {
    name: "Other income",
    kind: "income",
    helpText: "Income that does not fit salary, side work, or investments.",
  },
  {
    name: "Groceries",
    kind: "expense",
    helpText: "Food and household staples from stores and bakeries.",
  },
  {
    name: "Dining out",
    kind: "expense",
    helpText: "Restaurants, cafés, takeaway meals, and delivery.",
  },
  {
    name: "Housing",
    kind: "expense",
    helpText: "Rent, mortgage, and related housing payments.",
  },
  {
    name: "Utilities",
    kind: "expense",
    helpText: "Electricity, heating, water, internet, and mobile.",
  },
  {
    name: "Transport",
    kind: "expense",
    helpText: "Fuel, public transit, car sharing, and local rides.",
  },
  {
    name: "Health",
    kind: "expense",
    helpText: "Medical, dental, pharmacy, and related care.",
  },
  {
    name: "Insurance",
    kind: "expense",
    helpText: "Insurance premiums such as health, home, or auto.",
  },
  {
    name: "Entertainment",
    kind: "expense",
    helpText: "Streaming, games, events, and tickets.",
  },
  {
    name: "Shopping",
    kind: "expense",
    helpText: "Clothes, household goods, and general retail.",
  },
  {
    name: "Tech",
    kind: "expense",
    helpText: "Hardware, software, apps, and hosting.",
  },
  {
    name: "Travel",
    kind: "expense",
    helpText: "Trip transport, lodging, museums, and trip tickets.",
  },
  {
    name: "Education",
    kind: "expense",
    helpText: "Tuition, courses, and learning materials.",
  },
  {
    name: "Personal care",
    kind: "expense",
    helpText: "Haircuts, toiletries, and cosmetics.",
  },
  {
    name: "Gifts & donations",
    kind: "expense",
    helpText: "Presents and charitable donations.",
  },
  {
    name: "Hobbies",
    kind: "expense",
    helpText: "Craft, sport, and hobby supplies.",
  },
  {
    name: "Other",
    kind: "expense",
    helpText: "Cash withdrawals, bank fees, and miscellaneous spend.",
  },
] as const;

export const STARTER_CATEGORY_NAMES = STARTER_CATEGORIES.map((c) => c.name);
