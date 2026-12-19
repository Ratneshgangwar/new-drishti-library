# Collect student fees with Razorpay

## Try the flow

1. Deploy the updated backend and frontend to staging with a separate MongoDB replica set or Atlas database. Use a test student. Razorpay test payments create receipts in the database just like real ones.
2. In the Razorpay Dashboard, switch to **Test Mode** and generate a Key ID and Key Secret under **Account & Settings → API Keys**.
3. Add three backend environment variables in Render. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to the pair from Razorpay. For `RAZORPAY_WEBHOOK_SECRET`, choose a separate random secret. Keep the secret values in Render and the Razorpay Dashboard.
4. Under **Account & Settings → Webhooks**, add the HTTPS URL of the staging backend followed by `/api/payments/razorpay/webhook`. Choose **payment.captured** and enter the same webhook secret. Enable automatic capture under payment capture settings. Save the settings and redeploy the backend.
5. In **Admin → Students**, open the test profile. Save the joining date and monthly fee, for example ₹700. In the student account open **Fees & student services → Fees**, enter ₹500 and press **Pay with Razorpay**. Complete a successful test payment.
6. Verify the ₹500 receipt appears under **My receipts**, the profile shows ₹200 outstanding, and the seat request can be submitted if that payment covers the current fee period. An abandoned checkout leaves the balance untouched. If the browser closes after payment, the captured-payment webhook can issue the same receipt.
7. Record the remaining ₹200 at reception as Cash or UPI. The profile should show the month as fully paid. The admin and student can open or print the receipt for each payment.

## Fee rules

Periods start on the student's joining day. Three missed periods at ₹700 produce ₹2,100 in dues. Each payment settles the oldest outstanding month first. A payment applied only to older arrears does not qualify the student to request a seat for the current period. The seat still requires admin approval. When current dues are cleared, one upcoming period can be paid in advance.

If fees are paid at reception while a Razorpay checkout is open, any captured amount exceeding its quoted periods' remaining balance appears as **Unallocated payment** with a Razorpay reference. Reception should reconcile that amount before collecting again.

## Start live collections

Activate the merchant account with Razorpay and complete the onboarding and bank verification requested for your business. Switch to Live Mode, generate live keys, enable automatic capture, and create a live webhook with its own secret at the production backend. For the current Render service the URL is `https://new-drishti-library.onrender.com/api/payments/razorpay/webhook`. Set the matching three backend variables and deploy both frontend and backend. Confirm the first real receipt against a captured payment in the Razorpay Dashboard.

[Web checkout integration](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) · [API keys](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/) · [Webhooks](https://razorpay.com/docs/webhooks/setup-edit-payments/)
