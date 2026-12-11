// Short versions of the Privacy Policy and Terms of Use for the I Was There "About" panel.
// The full texts are the static pages /privacy and /terms.
export function LegalText() {
  return <>
    <details className="concert-legal"><summary>Privacy</summary>
      <p>You can start as a guest, with no account. Linking Google or a verified email is optional and lets you open your diary on other devices.</p>
      <p>We store your display name, the shows you mark as attended, going or saved, your favorite show, the lightsticks you link, and the memories you write (up to 1,000 characters). We also keep the reports you send.</p>
      <p>Your attendance, favorite and plans start private, and each show has its own visibility choice. Your fan profile is public only if you turn it on. Your display name and memories are published as soon as you save them, without review, so please don’t include other people’s personal data, links or email addresses. Anyone can report an entry, and we may hide or remove it.</p>
      <p>We use Supabase (database and sign-in), Vercel (hosting), Google (only if you sign in with it), Cloudflare Turnstile (bot checks), an email delivery service, OpenFreeMap and OpenStreetMap (maps) and cookie-free visit statistics. We don’t sell your data and we don’t show ads.</p>
      <p>Issue reports are private to the team. They include the technical details shown before you send them, never passwords or sign-in tokens. Screenshots are deleted after 90 days.</p>
      <p>You can remove a show or delete a memory in My Shows. To access, correct or delete your data or account, use Contact on the map, writing from your sign-in address or while you still have your guest session. You can also complain to your data protection authority (in Estonia, aki.ee).</p>
      <p><a href="/privacy">Read the full Privacy Policy</a></p>
    </details>
    <details className="concert-legal"><summary>Terms of use</summary>
      <p>Millennium Lights is a free, independent, unofficial fan project, not affiliated with the Backstreet Boys or their management. You must be at least 13 to use it.</p>
      <p>You keep ownership of what you write, and you let us show it on the service while it is published. You are responsible for it. Please don’t post hate, harassment, personal data of others, links, spam, or anything illegal, and don’t use bots to inflate counts.</p>
      <p>We may hide or delete content or accounts that break these rules. Show dates, cities and venues come from public sources and may be wrong or out of date, and attendance is self-reported. Always check the official Backstreet Boys website and your ticket seller.</p>
      <p>The service is a beta provided “as is”. It may change, fail or end, and data may be lost. To the extent the law allows, we are not liable for indirect loss. Estonian law applies, without removing your mandatory consumer rights.</p>
      <p><a href="/terms">Read the full Terms of Use</a></p>
    </details>
  </>;
}
