import { Link } from "react-router-dom";

const email = "connect.hiten@gmail.com";

export default function PrivacyPolicy() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-10 text-slate-900 sm:py-16">
      <title>Privacy Policy | Scheduler</title>
      <Link to="/" className="inline-flex items-center gap-2 font-serif text-xl">
        <img src="/logo.svg" alt="" className="size-6" />
        Scheduler
      </Link>
      <header className="my-10 border-b border-slate-200 pb-8">
        <h1 className="mb-3 font-serif text-5xl tracking-tight">Privacy Policy</h1>
        <p className="text-sm text-slate-600">Last updated December 20, 2026</p>
      </header>
      <article className="space-y-8 leading-7 text-slate-700 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-slate-950 [&_a]:underline [&_a]:underline-offset-4">
        <section>
          <h2>Information we collect</h2>
          <p>When you sign up for Scheduler, we store your name, email address
            and a hash of your password. We also store content you create or
            upload, including drafts, images, AI prompts and generated text,
            along with scheduling times and publishing history.</p>
        </section>
        <section>
          <h2>How we use your LinkedIn information</h2>
          <p>When you connect LinkedIn, we store your account or page identifier,
            display name or handle, profile image URL and connection status.
            We use these details to show you which account is connected and to
            send the posts you choose to publish or schedule to LinkedIn through
            our publishing provider, Zernio.</p>
        </section>
        <section>
          <h2>Access tokens and security</h2>
          <p>You authorize access through LinkedIn without giving Scheduler your
            LinkedIn password. Zernio manages the access and refresh tokens
            that allow publishing. Its{" "}
            <a href="https://zernio.com/privacy-policy">privacy policy</a>{" "}
            describes how it encrypts stored tokens. Scheduler saves a Zernio
            account ID for this connection and excludes tokens from the account
            details sent to your browser.</p>
        </section>
        <section>
          <h2>Other services that process content</h2>
          <p>When you upload media, we use Cloudinary to host it. When you use
            the AI composer, we send your prompt and generation instructions
            to Google Gemini to create suggested content.</p>
        </section>
        <section>
          <h2>Disconnect your LinkedIn account</h2>
          <p>Sign in, open <Link to="/accounts">Accounts</Link>, and select the
            plug icon labeled “Disconnect account” beside LinkedIn. Confirm
            to remove the connection from Zernio and Scheduler. Disconnecting
            leaves your Scheduler content and previously published LinkedIn
            posts in place. You can remove published posts directly on LinkedIn.</p>
        </section>
        <section className="rounded-2xl bg-slate-50 p-6">
          <h2>Data deletion and contact</h2>
          <p>To request deletion, email us from the address you use for Scheduler
            with the subject “Data deletion request”. Tell us whether to delete
            your entire account or specific data, such as your LinkedIn
            connection details or drafts. We may ask you to verify ownership.
            Please leave out passwords and access tokens.</p>
          <p className="mt-4">For deletion requests or privacy questions, contact{" "}
            <a className="break-words font-medium" href={"mailto:" + email}>{email}</a>.</p>
        </section>
      </article>
    </main>
  );
}
