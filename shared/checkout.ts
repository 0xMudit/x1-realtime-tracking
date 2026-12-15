// The demo wallet and fares are whole rupees. Payment receipts use paise.
export const openingBalance = 100_000;
export const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN");
export const ratingLabels = ["How was your ride?", "Poor", "Fair", "Good", "Very good", "Excellent"];
export const paymentLabel = (provider?: string) =>
  provider === "x1-wallet" ? "X1 Wallet" : provider === "stripe-test" ? "Stripe test" : "X1 sandbox";
export const walletStorageKey = "x1.demo-credit.v1";
export type DemoCredit = { key?: string; balance: number };
