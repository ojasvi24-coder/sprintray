/** All money in the app is integer cents. Format only at the edge. */
export const usd = (cents: number) =>
  `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Whole dollars read cleaner in sentences ("$1,500"); cents show only when there are some. */
export const usdShort = (cents: number) => (cents % 100 === 0 ? usd(cents).replace(/\.00$/, "") : usd(cents));
