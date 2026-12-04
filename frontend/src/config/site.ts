export interface NavLink {
  label: string;
  href: string;
}

export const siteConfig = {
  brand: {
    name: 'Maison Lumière',
    tagline: 'Curated Luxury & Timeless Craft',
    description:
      'An international luxury maison offering artisanal home objects, fine leather goods, and contemporary fragrances.',
    email: 'concierge@maisonlumiere.example',
    phone: '+1 (212) 555-0194',
    address: '742 Madison Avenue, Suite 4B, New York, NY 10065',
  },
  navigation: [
    { label: 'Shop', href: '/shop' },
    { label: 'Collections', href: '/shop?featured=true' },
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ] satisfies NavLink[],
  footer: {
    shop: [
      { label: 'All Pieces', href: '/shop' },
      { label: 'Featured Collection', href: '/shop?featured=true' },
      { label: 'Home & Objects', href: '/shop?category=home-objects' },
      { label: 'Leather Goods', href: '/shop?category=leather-goods' },
      { label: 'Fragrance', href: '/shop?category=fragrance' },
    ] satisfies NavLink[],
    clientCare: [
      { label: 'Contact Concierge', href: '/contact' },
      { label: 'FAQ', href: '/faq' },
      { label: 'Shipping & Returns', href: '/shipping-returns' },
      { label: 'My Account', href: '/account' },
      { label: 'Order History', href: '/account/orders' },
    ] satisfies NavLink[],
    legal: [
      { label: 'Privacy Policy', href: '/privacy-policy' },
      { label: 'Terms of Service', href: '/terms' },
    ] satisfies NavLink[],
    social: [
      { label: 'Instagram', href: 'https://instagram.com/maisonlumiere.example' },
      { label: 'Pinterest', href: 'https://pinterest.com/maisonlumiere_example' },
      { label: 'LinkedIn', href: 'https://linkedin.com/company/maisonlumiere-example' },
    ] satisfies NavLink[],
  },
} as const;
