/** Both sides of a comparison in crores, so 42 Cr is never set against 2,870 lakh. */
export const plainValue = (c: { rawValueFormatted: string; inrCrores: number | null }) =>
  c.inrCrores !== null && Math.abs(c.inrCrores) >= 1 ? `₹${(Math.round(c.inrCrores * 100) / 100).toLocaleString('en-IN')} Cr` : c.rawValueFormatted;

export const plainGap = (q: { absDelta: number; unit: string }) =>
  q.unit === 'pp' ? `${q.absDelta} points` : q.unit === 'INR Cr' ? `₹${q.absDelta.toLocaleString('en-IN')} Cr` : q.unit === 'USD M' ? `$${q.absDelta}M` : `${q.absDelta.toLocaleString('en-IN')} ${q.unit}`;

export const PLAIN: Record<string, string> = {
  revenue: 'Revenue', arr: 'Annual recurring revenue', gmv: 'GMV', revenue_growth: 'Revenue growth', gross_margin: 'Gross margin',
  cash_burn: 'Monthly burn', runway: 'Runway', customer_count: 'Customers',
};
export const plainMetric = (category: string, label: string) => PLAIN[category] ?? label.replace(/\s*[(%].*$/, '').replace(/ ([A-Z])([a-z])/g, (_, a, b) => ` ${a.toLowerCase()}${b}`);
