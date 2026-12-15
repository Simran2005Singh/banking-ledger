export const toPaise = (rupees) => Math.round(rupees * 100);

export const formatINR = (paise) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);