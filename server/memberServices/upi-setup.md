# Collect fees with the library's QR

1. Deploy the frontend and backend from the same revision. The backend uses the portal's MongoDB transaction support.
2. Sign in as an admin. Open **Fees & renewals → Payment QR → Upload payment QR**, upload a clear JPG, PNG or WebP of the reusable UPI QR at reception, and verify the displayed UPI ID against the bank app and tick the recipient confirmation before choosing **Save library QR**. The active image and recipient appear on this tab after saving. To change the receiver, use **Replace payment QR**. The portal stores the image in the library's database. On the admin phone, allow the portal's notifications while signed in.
3. Save the student's joining date and monthly fee in their profile. The student opens **Fees → Amount to pay → Pay Online**. They see the saved library QR and can scan it or tap **Open UPI app** on the same phone. They enter the displayed amount in the UPI app.
4. After payment the student submits the 12-digit bank UTR. The admin receives a phone alert with the student's name and amount. **Fees & renewals → Verify payments** lists pending reports even if phone notifications are off.
5. Check the amount, recipient and UTR against a credit in the library bank account. Choose **Confirm payment** to issue the receipt, or **Reject** and enter a reason for the student. The student receives the decision through their account and, when enabled, by phone notification.

For a ₹700 current period, a confirmed ₹500 report produces one ₹500 receipt and leaves ₹200 in the student's profile. Payments settle the oldest outstanding period first. Seat eligibility starts when a payment is credited to the current period. If staff already entered a matching UPI payment at reception with its UTR, confirmation links that receipt.

If the bank credit and the fee balance changed independently while a QR was open, the receipt shows any amount that could not be applied. Reception should reconcile that amount before collecting more money.
