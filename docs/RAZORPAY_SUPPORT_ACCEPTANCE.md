# Razorpay support payment acceptance and operations

Status: candidate only. Do not publish or accept payments until Razorpay confirms the voluntary support use case, relevant domestic/international methods, currency eligibility and fee-bearer behavior. No API credentials, additional database, paid infrastructure or checkout JavaScript are needed for the hosted link.

## Release gate

- Confirm the intended beneficiary and displayed business name on the founder-provided hosted page. Verify permitted payment purposes and methods in writing with Razorpay. A general international activation is not evidence that voluntary support or Razorpay.me is eligible.
- Confirm whether the intended contribution, processing fee, GST and currency conversion are shown before payment and whether any amount is deducted from the merchant. Do not claim full net receipt until reconciled. If the hosted link cannot meet the requirement, do not promote it as satisfying that requirement; reassess Standard Checkout with scoped secrets and account approval.
- Run `npm ci --ignore-scripts --no-fund --no-audit`, then `node scripts/build-site.mjs --target=production`, `node scripts/release-check.mjs dist` and `node --test tests/*.test.mjs`. Run the existing protected release-readiness workflow for the exact source revision, including the cross-browser and accessibility gates. Do not bypass the production approval described in the main branch's docs/WORKERS_PRODUCTION_RELEASE.md.
- Browser acceptance intercepts the payment destination before any network request to Razorpay, exercises desktop and mobile navigation, and verifies the original tool stays open. It is not payment processing or bank settlement evidence.

## Founder-controlled real payment acceptance

Only after provider approval and explicit authorisation for a real transaction:
1. Open the intended payment page independently. Confirm the correct merchant, currency, contribution, fees, taxes and total before authorisation. Start with the smallest eligible domestic contribution from a consenting payer. Do not request or share OTPs, card numbers, UPI PINs or passwords.
2. In Razorpay Dashboard > Transactions, record the transaction reference, currency, amount, capture state, charges and taxes. A pending/authorised payment is not necessarily captured. Check the payer-facing receipt or confirmation; configure receipt notifications only if needed and permitted.
3. In Settlements, match the payment to the settlement ID and bank reference. In Reports, download Payments and Settlement Reconciliation reports privately. Compare the intended amount in settlement currency against actual bank credit, accounting for exchange rates, provider fees, taxes, refunds, chargebacks, adjustments and settlement batching. Check that customer-borne fees do not reduce the intended amount. Document the observed result rather than assuming a tariff.
4. Repeat only for authorised, permitted international methods/currencies using a consenting genuine payer. Keep other methods disabled or do not publish unsupported claims; confirm with Razorpay whether the hosted page can restrict methods/countries.
5. For an approved refund, use the original payment record in Razorpay Dashboard; verify refund status and actual settlement adjustment. Never issue a duplicate or unapproved refund. A refund can involve non-reversed fees; confirm the account-specific rules.
6. Retain payment evidence securely outside public GitHub. Log only redacted acceptance results (method, currency, test date, pass/fail, reason). Do not publish customer identities, full receipts or banking details.

## Support and privacy

The site privacy notice includes the hosted payment processor, transaction record handling, optional nature of support, and a refund enquiry channel. Founder must review these disclosures and confirm the applicable legal/tax classification before publication. No charitable tax benefit, universal currency availability, or guaranteed net settlement is claimed.

## References

- https://razorpay.com/privacy-policy/
- https://razorpay.com/buyer-privacy-notice/
- https://razorpay.com/docs/payments/payments/dashboard/
- https://razorpay.com/terms/

No payment is initiated by CI or by this runbook. Account-level fees, receipts, bank credit and international eligibility are manual acceptance gates, not simulated success.
