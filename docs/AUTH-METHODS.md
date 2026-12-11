# Sign-in methods (Experimental)

The diary starts as a guest on this device (anonymous session, no email). Accounts exist only so a diary can be opened on another device.

| Variable | Effect | Needs in Supabase |
|---|---|---|
| `VITE_AUTH_GOOGLE=on` | "Sign in with Google" (returning users) and "Link my Google account" (guests) | Google provider on, manual linking on |
| `VITE_AUTH_PASSWORD=on` | email + password sign-in, and "Link email and password" for guests (minimum 10 characters) | Email provider on; "Confirm email" off while no email provider is ready |
| `VITE_AUTH_MAGIC_LINK=off` | hides the email link (default: on). Remove it, or set `on`, once SES is out of sandbox | SMTP + templates with `{{ .ConfirmationURL }}` |

Set them in Vercel **Preview only**. `VITE_FAN_IDENTITY` stays `off` in Production.

## Google
1. Google Cloud Console → APIs & Services → OAuth consent screen (External) → Credentials → Create OAuth client ID → Web application.
2. Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback` (Supabase shows it in Authentication → Sign In / Providers → Google).
3. Paste Client ID and Client Secret in Supabase (Authentication → Sign In / Providers → Google) and enable it.
4. Authentication → URL Configuration: add `https://<your-preview-host>/i-was-there?tab=my-shows` to Redirect URLs.

## Password without email confirmation (decision recorded)
With "Confirm email" off, an address is accepted without proof that the person owns it, and there is no password recovery. Do not treat such accounts as verified. Turn "Confirm email" back on, and `VITE_AUTH_MAGIC_LINK` back on, when the email provider is out of sandbox. The setting is project-wide.
