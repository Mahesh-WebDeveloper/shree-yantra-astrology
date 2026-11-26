# OTP and checkout rollout

Selecting a valid Indian mobile number in Android's SIM chooser fills the field
and requests the OTP once. Typing a number or pre-filling the last verified number
uses the Send OTP button. The last verified number is stored in SecureStore.
This is a convenience value only; every login still requires server verification.

Popup-free Android OTP requires the release application's 11-character SMS
Retriever hash in the approved MSG91/DLT SMS template. The current approved
template is documented in backend/docs/msg91-otp.md as having no app hash.
Until that template is approved and a real signed APK is tested, retain the
working SMS User Consent fallback. After approval, build with:

    EXPO_PUBLIC_OTP_SMS_RETRIEVER_READY=true

Use the hash for the actual installed signing certificate. A Google Play signing
certificate and a locally signed APK may require different hashes. Verify the
complete incoming SMS contains the matching hash before enabling the flag.

Checkout reuses real account contact data, hides contact fields where supported,
and preselects UPI only when Razorpay's contact/email prerequisites are satisfied.
Mandatory provider contact checks, UPI app choice, and mandate approval may still
be shown. No fabricated phone or email is sent.

Device validation required: first login, returning phone autofill, OTP arriving
before send response, resend, wrong OTP, second-device login invalidating the
first session, and real Razorpay mandate checkout. These mobile changes require
a newly built and installed APK; backend deployment alone cannot apply them.
