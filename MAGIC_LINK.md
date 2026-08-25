# Substack Magic Signup Link

Paste this link into your Substack welcome email to give subscribers free lifetime access:

```
```

## How it works

1. Subscriber clicks the link → `/signup` validates the key server-side (`/api/invite/check`)
2. Valid → "Free lifetime access unlocked!" page with a **Create account with Google** button
3. Invalid/no key → pointed to subscribe on Substack

## Protection & rotation

- The key is a 48-char random hex string — only people who received the welcome email have it
- Stored as `SUBSTACK_INVITE_KEY` env var (set in `.env` locally **and in Vercel environment variables**)
- Validation endpoint is rate-limited (20 checks / 15 min / IP)
- **To rotate:** change `SUBSTACK_INVITE_KEY`, redeploy, and update the welcome post — old links die instantly

## Note

Since it's one shared link, anyone who forwards the welcome email can also sign up.
For per-subscriber single-use links, see the upgrade path discussed with the agent.

## Suggested welcome-post copy

> 🎁 **Free lifetime access:** As a subscriber, you get StartupWiki Pro free forever.
> Claim it here: [your magic link]
