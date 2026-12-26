import { calculateEmi } from "./loanMath";
const base = {
  vehiclePrice: 1000000,
  downPayment: 200000,
  interestRate: 9,
  tenureYears: 5,
};
test("EMI matches a reducing-balance illustration and total cash outflow", () => {
  const r = calculateEmi(base);
  expect(r.monthlyEmi).toBeCloseTo(16606.684, 2);
  expect(r.totalOutflow).toBeCloseTo(r.totalLoanPayment + 200000, 6);
});
test("zero interest, fully paid vehicles and tiny positive rates stay finite", () => {
  expect(calculateEmi({ ...base, interestRate: 0 }).monthlyEmi).toBeCloseTo(
    800000 / 60,
    6,
  );
  expect(calculateEmi({ ...base, downPayment: 1000000 }).monthlyEmi).toBe(0);
  expect(calculateEmi({ ...base, interestRate: 1e-10 }).monthlyEmi).toBeCloseTo(
    800000 / 60,
    4,
  );
});
test("blank, negative, non-finite and contradictory inputs are rejected rather than clamped", () => {
  for (const patch of [
    { vehiclePrice: "" },
    { vehiclePrice: 0 },
    { vehiclePrice: Infinity },
    { downPayment: -1 },
    { downPayment: 1000001 },
    { interestRate: -1 },
    { interestRate: 101 },
    { tenureYears: 0 },
    { tenureYears: 2.5 },
  ])
    expect(calculateEmi({ ...base, ...patch })).toBeNull();
});
