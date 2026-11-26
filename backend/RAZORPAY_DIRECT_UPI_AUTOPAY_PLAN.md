# Direct UPI AutoPay migration

## Current production flow

`mobile/src/screens/PaymentScreen.tsx` opens Razorpay Standard Checkout with a
`subscription_id`. The backend creates a Razorpay Subscription against the
monthly plan, schedules its first ₹199 cycle seven days later, and adds the ₹1
trial authorisation. Razorpay owns the recurring schedule, retries, and
subscription events. The app only preselects UPI when both real customer phone
and email are available, as required by Razorpay's Checkout documentation.

## Direct UPI app flow

Razorpay documents a separate server-to-server (S2S) UPI AutoPay flow:

1. Create a Razorpay customer and a ₹1 order with a monthly token mandate
   capped at ₹199 per debit.
2. Call `POST /v1/payments/create/upi` with `recurring: "1"` and
   `upi.flow: "intent"`. The response includes a Razorpay-generated
   `upi://mandate` link. Open that link with Android UPI intent handling. Never
   construct or alter the link in the app.
3. On return, fetch the payment and token from Razorpay on the backend and
   grant trial access only after captured payment and confirmed mandate.
4. Seven days later, create and charge a ₹199 recurring order using the token.
   Build a durable scheduler, pre-debit notification handling, idempotent
   retries, reconciliation, signed webhooks, cancellation, and entitlement
   updates. Repeat monthly while the mandate remains active.
5. If no compatible UPI app is installed, retain the current Standard Checkout
   as a fallback. Existing `sub_` subscriptions continue on their current path.

This S2S flow is **not** a way to obtain an intent link for an existing
`subscription_id`. It creates a token-based mandate, which means Razorpay's
current plan and automatic subscription billing are not used for those new
customers. Simply opening a `upi://pay` link would create a one-time payment,
not a recurring mandate.

## Prerequisite

Razorpay's S2S UPI Intent documentation says the merchant must contact Razorpay
Support to enable the feature. Confirm that S2S UPI **recurring mandate Intent**
is enabled for both test and live merchant IDs, including
`POST /v1/payments/create/upi` returning a `upi://mandate` link. Confirm support
for this merchant category and token-based subsequent debit APIs. No live
checkout should be switched until a test mandate, token, ₹199 debit,
cancellation, and webhook reconciliation have passed.

Official documentation:

- https://tfs.np.razorpay.in/docs/payments/payment-gateway/s2s-integration/recurring-payments/upi/authorization-transaction
- https://tfs.np.razorpay.in/docs/payments/payment-gateway/s2s-integration/payment-methods/upi/intent
- https://tfs.np.razorpay.in/docs/payments/payment-gateway/s2s-integration/recurring-payments/upi
- https://hdfcbank-collectnow-docs.razorpay.com/payments/payment-gateway/react-native-integration/standard/integration-steps-android/
