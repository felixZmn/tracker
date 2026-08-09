export type PrimaryNavItem = {
  label: string;
  href: string;
};

/** Shared destinations for horizontal nav and phone PrimaryNavMenu. */
export const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Households", href: "/households" },
];
