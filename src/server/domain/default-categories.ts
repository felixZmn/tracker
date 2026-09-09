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
    helpText: "Food and household staples bought at stores.",
  },
  {
    name: "Dining out",
    kind: "expense",
    helpText: "Restaurants, cafés, takeout, and meal delivery.",
  },
  {
    name: "Housing",
    kind: "expense",
    helpText: "Rent, mortgage, and related housing payments.",
  },
  {
    name: "Utilities",
    kind: "expense",
    helpText:
      "Household utilities plus self-hosted or cloud server and VPS bills from hosting providers.",
  },
  {
    name: "Transport",
    kind: "expense",
    helpText: "Fuel, public transit, rideshares, and vehicle costs.",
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
    helpText:
      "Leisure, media, and events — not primarily recurring software tools or SaaS.",
  },
  {
    name: "Shopping",
    kind: "expense",
    helpText: "Goods and general retail purchases.",
  },
  {
    name: "Subscriptions",
    kind: "expense",
    helpText:
      "Recurring software and digital tools, including personal or hobby SaaS such as coding assistants.",
  },
  {
    name: "Travel",
    kind: "expense",
    helpText: "Trips, lodging, and other travel-related spend.",
  },
  {
    name: "Education",
    kind: "expense",
    helpText: "Tuition, courses, and learning materials.",
  },
  {
    name: "Personal care",
    kind: "expense",
    helpText: "Haircuts, toiletries, and wellness products or services.",
  },
  {
    name: "Gifts & donations",
    kind: "expense",
    helpText: "Gifts to others and charitable donations.",
  },
] as const;

export const STARTER_CATEGORY_NAMES = STARTER_CATEGORIES.map((c) => c.name);
