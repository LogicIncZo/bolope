import { pathToFileURL } from "node:url";
import { join } from "node:path";
const ORIG = process.env.ORIG;
const N = Number(process.argv[2] || 1000);
const { upiqrSync } = await import(pathToFileURL(join(ORIG, "dist/index.js")).href);
const params = { payeeVPA: "merchant@okhdfcbank", payeeName: "Merchant Store", amount: "499.00", currency: "INR", transactionNote: "Order 42" };
const options = { errorCorrectionLevel: "M" };
for (let i = 0; i < N; i++) upiqrSync(params, options);
