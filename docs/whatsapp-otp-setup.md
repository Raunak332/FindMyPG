# Sending login codes over WhatsApp

Customer and owner-dashboard OTPs are sent by the Auth service. With
`SMS_PROVIDER=whatsapp` they go out as a WhatsApp **authentication template**
with a **Copy code** button, through Meta's WhatsApp Cloud API. No DLT
registration is needed (that is only for SMS in India).

Code: `backend/auth/src/auth/sms/` (`whatsapp-cloud.provider.ts`, chosen in
`otp-sender.service.ts`). To add SMS later (e.g. MSG91), implement
`SmsProvider` and add a case in `OtpSenderService`.

## One-time setup on Meta

1. **Meta Business portfolio.** At business.facebook.com create a business
   portfolio for FindMyPG. Start **Business verification** (Settings >
   Security Center) with your business documents (GST, Udyam, or similar).
   Unverified accounts can still send, but with a low daily limit of new
   recipients; verification lifts it and lets you show a display name.
2. **Developer app.** At developers.facebook.com create an app of type
   **Business**, link it to the portfolio, and add the **WhatsApp** product.
   This creates a WhatsApp Business Account (WABA) and a free test number.
3. **A phone number.**
   - **For now (testing):** use the free **test number** Meta creates in the
     app's WhatsApp > API Setup page. Its **Phone number ID** is shown there.
     It can only message up to 5 recipient numbers that you add and verify on
     that page (add your own number and any testers). No payment needed.
   - **For launch:** buy a new SIM for FindMyPG. In WhatsApp Manager > Phone
     numbers, add it (it must receive an SMS or call for verification and must
     **not** be on the WhatsApp or WhatsApp Business app). Set the display
     name to "FindMyPG" (Meta reviews it). Then switch
     `WHATSAPP_PHONE_NUMBER_ID` to the new number's ID; nothing else changes.
   - Don't use your personal number: once a number is on the Cloud API it
     stops working in the WhatsApp app on your phone.
4. **Payment method.** In WhatsApp Manager > Settings > Payment methods add a
   card. Authentication messages are charged per delivered message.
5. **Authentication template.** WhatsApp Manager > Message templates > Create:
   - Category: **Authentication**, type **One-time passcode**
   - Name: `login_otp`, language: **English** (code `en`)
   - Code delivery: **Copy code**
   - Optional: add the security recommendation and "expires in 5 minutes"
     (our codes live 5 minutes).
   Authentication templates use Meta's fixed text, so they are usually
   approved within minutes.
6. **Permanent token.** Business settings > Users > **System users** > Add an
   admin system user. Click **Assign assets**, give it the app (full control)
   and the WhatsApp account (full control). Then **Generate token** for the
   app, expiry **Never**, with permissions `whatsapp_business_messaging` and
   `whatsapp_business_management`. Store it only in the host's secrets.

## Environment variables (Auth service)

| Variable | Value |
| --- | --- |
| `SMS_PROVIDER` | `whatsapp` |
| `WHATSAPP_ACCESS_TOKEN` | System user token from step 6 |
| `WHATSAPP_PHONE_NUMBER_ID` | Phone number ID from step 3 |
| `WHATSAPP_OTP_TEMPLATE_NAME` | `login_otp` (default) |
| `WHATSAPP_OTP_TEMPLATE_LANGUAGE` | `en` (default; must match the template) |
| `WHATSAPP_API_VERSION` | `v25.0` (default) |

The service refuses to start with `SMS_PROVIDER=whatsapp` and no token or
phone number ID.

## Things to know

- **Cost:** Meta's India rate for authentication messages is about
  ₹0.115 per delivered message (rates from 1 Oct 2026; GST may apply on
  top). Check https://business.whatsapp.com/products/platform-pricing for
  the current rate.
- **People without WhatsApp can't log in.** The Cloud API accepts the send
  even when the number has no WhatsApp; delivery fails silently later. Add
  SMS (MSG91) as a fallback before that matters.
- **Spend caps** `SMS_HOURLY_CAP` / `SMS_DAILY_CAP` apply to WhatsApp sends
  too.
- Errors from Meta are logged by the Auth service as
  `WhatsApp OTP send failed: status=... code=...` and the client gets
  `503 SMS_PROVIDER_UNAVAILABLE`. Common codes: 132001 (template name or
  language wrong), 190 (token expired or invalid), 131030 (test number can
  only send to numbers added as test recipients).
