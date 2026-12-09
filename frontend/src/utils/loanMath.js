// Reducing-balance illustration; no lender eligibility assumptions.
export function calculateEmi(values) {
  const fields = ["vehiclePrice", "downPayment", "interestRate", "tenureYears"];
  if (fields.some((k) => values[k] == null || String(values[k]).trim() === ""))
    return null;
  const [vehiclePrice, downPayment, annualRate, years] = fields.map((k) =>
    Number(values[k]),
  );
  if (
    ![vehiclePrice, downPayment, annualRate, years].every(Number.isFinite) ||
    vehiclePrice <= 0 ||
    vehiclePrice > 1e9 ||
    downPayment < 0 ||
    downPayment > vehiclePrice ||
    annualRate < 0 ||
    annualRate > 100 ||
    !Number.isInteger(years) ||
    years < 1 ||
    years > 7
  )
    return null;
  const loanAmount = vehiclePrice - downPayment,
    months = years * 12,
    r = annualRate / 1200;
  const growth = Math.expm1(months * Math.log1p(r));
  const monthlyEmi = !loanAmount
    ? 0
    : !r
      ? loanAmount / months
      : (loanAmount * r * (growth + 1)) / growth;
  const totalLoanPayment = monthlyEmi * months;
  return {
    vehiclePrice,
    downPayment,
    downPaymentPercent: (downPayment / vehiclePrice) * 100,
    loanAmount,
    annualRate,
    months,
    monthlyEmi,
    totalLoanPayment,
    totalInterest: Math.max(0, totalLoanPayment - loanAmount),
    totalOutflow: downPayment + totalLoanPayment,
  };
}
