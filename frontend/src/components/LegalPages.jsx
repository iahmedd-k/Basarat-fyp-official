import './LegalPages.css'

function PolicyLayout({ children, title, description, page }) {
  const isPrivacy = page === 'privacy'

  return (
    <div className="public-legal-shell">
      <header className="public-legal-header">
        <a className="public-legal-brand" href="/" aria-label="Basarat home">
          <div className="flex items-end gap-0.5 h-6" aria-hidden="true">
            <span className="w-1.5 h-3 rounded-full bg-emerald-500/70" />
            <span className="w-1.5 h-4.5 rounded-full bg-emerald-600" />
            <span className="w-1.5 h-6 rounded-full bg-emerald-400" />
          </div>
          <span className="font-bold text-base tracking-tight text-slate-900 font-sans">Basarat</span>
          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            PSX
          </span>
        </a>
        <nav aria-label="Legal pages">
          <a href="/privacy" aria-current={isPrivacy ? 'page' : undefined}>Privacy</a>
          <a href="/terms" aria-current={!isPrivacy ? 'page' : undefined}>Terms</a>
        </nav>
      </header>

      <main className="public-legal-main">
        <section className="public-legal-hero">
          <div className="public-legal-container">
            <p className="public-legal-eyebrow">BASARAT · {isPrivacy ? 'PRIVACY' : 'TERMS'}</p>
            <h1>{title}</h1>
            <p>{description}</p>
            <span className="public-legal-date">Last updated: November 19, 2026</span>
          </div>
        </section>

        <div className="public-legal-container public-legal-content">
          <nav className="public-legal-toc" aria-label="On this page">
            <span>ON THIS PAGE</span>
            {isPrivacy ? (
              <>
                <a href="#overview">Overview</a>
                <a href="#google-data">Google sign-in data</a>
                <a href="#other-data">Other information</a>
                <a href="#use-and-protection">Use and sharing</a>
                <a href="#retention-and-choices">Storage and choices</a>
                <a href="#changes">Policy updates</a>
                <a href="#contact">Contact</a>
              </>
            ) : (
              <>
                <a href="#overview">Overview</a>
                <a href="#information">Research and data</a>
                <a href="#use-and-protection">Responsible use</a>
                <a href="#your-choices">Availability and liability</a>
                <a href="#contact">Contact</a>
              </>
            )}
          </nav>
          <article className="public-legal-article">{children}</article>
        </div>
      </main>

      <footer className="public-legal-footer">
        <a className="public-legal-brand" href="/">Basarat</a>
        <span>© {new Date().getFullYear()} Basarat — Educational FYP Project</span>
        <nav aria-label="Legal pages">
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
        </nav>
      </footer>
    </div>
  )
}

function PrivacyPage() {
  return (
    <PolicyLayout
      description="A clear explanation of the information used to sign in to Basarat with Google, and how we handle it."
      page="privacy"
      title="Privacy policy"
    >
      <section id="overview">
        <span className="public-legal-index">01 / OVERVIEW</span>
        <h2>Your privacy matters.</h2>
        <p>
          This Privacy Policy explains what information Basarat collects, how we use and share it,
          and the choices available to you. It applies to the Basarat mobile application, the
          Basarat investment intelligence service for the Pakistan Stock Exchange (PSX), and this
          public website.
        </p>
        <p>
          Google sign-in is optional. If you choose it, the Google account information described
          below is used to create or access your Basarat account. We do not receive your Google
          password and do not use Google sign-in to access Google services such as Gmail, Drive,
          or Contacts.
        </p>
      </section>
      <section id="google-data">
        <span className="public-legal-index">02 / GOOGLE SIGN-IN DATA</span>
        <h2>Information received from Google</h2>
        <p>
          When you choose “Continue with Google,” Basarat receives the following basic profile
          information from Google, to the extent it is available and authorized by you:
        </p>
        <ul>
          <li><strong>Email address</strong> — used to identify you, create your account, or connect Google sign-in to an existing Basarat account with the same email address.</li>
          <li><strong>Name</strong> — used as your account’s display name when provided.</li>
          <li><strong>Profile picture URL</strong> — used as your Basarat account avatar when provided.</li>
          <li><strong>Google account identifier</strong> — a unique account identifier used to recognize your Google-linked account on later sign-ins.</li>
        </ul>
        <p>
          Basarat processes the Google sign-in token to authenticate your request. The token is
          used for authentication and is not stored as part of your Basarat profile. Basarat does
          not receive your Google password, request access to your Google content, or use this
          information for advertising, sale of data, or training generative AI models.
        </p>
      </section>
      <section id="other-data">
        <span className="public-legal-index">03 / OTHER INFORMATION</span>
        <h2>Information you provide when using Basarat</h2>
        <p>
          If you use the Basarat application and its features, we also collect information you
          choose to provide or create in the service. Depending on which features you use, this
          may include:
        </p>
        <ul>
          <li><strong>Account and profile details</strong>, such as your username, name, optional phone number, profile image, and account preferences.</li>
          <li><strong>Investment information</strong>, such as watchlists, portfolio transactions you enter, investment horizon, risk tolerance, sector preferences, and alert settings.</li>
          <li><strong>Content and communications</strong>, such as community posts and comments, messages or prompts you send to the in-app assistant, and saved assistant conversations.</li>
          <li><strong>App and device information</strong>, such as device name, platform, and a push-notification registration token when you register a device for notifications.</li>
        </ul>
        <p>
          You can choose whether to provide optional profile details and whether to use features
          that require additional information. If you provide portfolio or investment details,
          they are used to operate the corresponding portfolio, analytics, alert, or
          personalization features.
        </p>
      </section>
      <section id="use-and-protection">
        <span className="public-legal-index">04 / USE & SHARING</span>
        <h2>How we use information</h2>
        <p>We use information to:</p>
        <ul>
          <li>create, secure, and maintain your account and authenticate sign-ins;</li>
          <li>display and update your profile information;</li>
          <li>provide the market research, portfolio analysis, alerts, community, and assistant features you choose to use;</li>
          <li>maintain, troubleshoot, and protect the reliability and security of Basarat; and</li>
          <li>respond to your support requests and comply with legal obligations.</li>
        </ul>
        <p>
          <strong>Google user data is used only to provide or improve user-facing features that
          are visible in the Basarat application.</strong> In particular, Google profile data is
          used for account registration, account matching, sign-in, and your Basarat profile. It
          is not sold, used for advertising, or used to train generalized AI or machine-learning
          models.
        </p>
        <p>
          We do not sell personal information. We share information only when necessary with
          service providers that host, store, secure, or help operate Basarat; when you ask us to
          use a feature that requires another provider; when required by law or valid legal
          process; or when reasonably necessary to protect users, the service, or legal rights.
          Service providers are permitted to process information only to provide their services
          to Basarat.
        </p>
        <p>
          If you use the in-app AI assistant, the prompts and context you submit may be sent to
          the AI service provider to generate a response. Do not include information in a prompt
          that you do not want processed for that purpose. Google sign-in data is not used as
          training data for that provider.
        </p>
      </section>
      <section id="retention-and-choices">
        <span className="public-legal-index">05 / STORAGE & YOUR CHOICES</span>
        <h2>Storage, security, and retention</h2>
        <p>
          Basarat stores account and feature data in systems used to operate the service. Google
          account identifiers and the profile information associated with your Basarat account
          are retained while the account remains active, so that we can recognize and provide
          access to your account. We apply administrative and technical safeguards intended to
          protect personal information from unauthorized access, alteration, disclosure, or loss.
          No method of storage or transmission can be guaranteed to be completely secure.
        </p>
        <p>
          You may stop using Google sign-in at any time and revoke Basarat’s access in your Google
          Account’s third-party connections settings. Revoking access does not automatically
          delete information already associated with your Basarat account.
        </p>
        <p>
          To request access to, correction of, or deletion of your Basarat account information,
          submit a request through the authenticated application or the official project support
          channel. We may ask you to verify your identity before acting on a request. We retain
          information for as long as needed to provide the educational service and then delete or
          de-identify it when no longer needed, unless a longer retention period is required for
          legal, security, dispute-resolution, or backup purposes.
        </p>
        <p>
          Google processes information it receives under{' '}
          <a href="https://policies.google.com/privacy" rel="noreferrer" target="_blank">Google’s Privacy Policy</a>.
          This policy describes Basarat’s handling of information after it is shared with us.
        </p>
      </section>
      <section id="changes">
        <span className="public-legal-index">06 / POLICY UPDATES</span>
        <h2>Changes to this policy</h2>
        <p>
          We may update this policy when our practices or legal requirements change. We will post
          the revised policy on this page and update the “Last updated” date. Please review this
          page periodically for the current policy.
        </p>
      </section>
      <section id="contact">
        <span className="public-legal-index">07 / CONTACT</span>
        <h2>Privacy questions or data requests</h2>
        <p>
          For questions about this policy, Google sign-in data, or to request access to, correction
          of, or deletion of your account information, submit a support request through the
          authenticated Basarat application or the official project support channel. Include enough
          information for us to understand and verify your request, but do not send your password
          or Google sign-in token.
        </p>
      </section>
    </PolicyLayout>
  )
}

function TermsPage() {
  return (
    <PolicyLayout
      description="The terms that apply when you visit the Basarat information site or use its investment research tools."
      page="terms"
      title="Terms of service"
    >
      <section id="overview">
        <span className="public-legal-index">01 / OVERVIEW</span>
        <h2>Using Basarat</h2>
        <p>
          These Terms of Service apply to your access to and use of Basarat, an investment
          intelligence platform focused on the Pakistan Stock Exchange. By accessing or using
          Basarat, you agree to these terms. If you do not agree, do not use the service.
        </p>
        <p>
          Basarat is an independent academic final-year project (FYP) created for educational and
          research demonstration. It is not affiliated with, endorsed by, or operated by the
          Pakistan Stock Exchange, PSX regulators, or Google. Google sign-in is used only for
          account authentication.
        </p>
      </section>
      <section id="information">
        <span className="public-legal-index">02 / INFORMATION</span>
        <h2>Research, data & no investment advice</h2>
        <p>
          Basarat may provide market data, analysis, forecasts, screening, portfolio tools, or
          other informational content for academic demonstration and educational purposes only.
          Data may be delayed or incomplete and is not offered as a commercial data service.
          This material is not investment, financial, legal, or tax advice, and does not constitute
          a recommendation, offer, or solicitation to buy or sell any security or financial product.
        </p>
        <p>
          Market data and analytical outputs may be delayed, incomplete, estimated, or incorrect.
          Forecasts and model outputs are inherently uncertain and are not guarantees of future
          results. You are responsible for independently evaluating information and for your
          investment decisions. Consult a qualified professional where appropriate.
        </p>
      </section>
      <section id="use-and-protection">
        <span className="public-legal-index">03 / RESPONSIBLE USE</span>
        <h2>Your account and acceptable use</h2>
        <p>
          Provide accurate account information and take reasonable steps to protect your sign-in
          credentials. You are responsible for activity carried out through your account. Notify
          us if you believe your account has been accessed without authorization.
        </p>
        <p>You agree not to:</p>
        <ul>
          <li>use the service unlawfully or to violate another person’s rights;</li>
          <li>attempt to disrupt, damage, probe, or gain unauthorized access to the service or its systems;</li>
          <li>misuse, resell, or redistribute service data in breach of applicable law or third-party rights; or</li>
          <li>misrepresent Basarat’s analysis as guaranteed, personalized financial advice.</li>
        </ul>
      </section>
      <section id="your-choices">
        <span className="public-legal-index">04 / AVAILABILITY & LIABILITY</span>
        <h2>Service availability and limitations</h2>
        <p>
          We may update, suspend, or discontinue features to maintain or improve the service.
          To the extent permitted by law, Basarat is provided “as is” and “as available,”
          without guarantees that it will be uninterrupted, error-free, or suitable for a
          particular purpose.
        </p>
        <p>
          To the extent permitted by applicable law, Basarat is not liable for indirect or
          consequential losses, investment losses, or decisions made in reliance on information
          provided by the service. Nothing in these terms limits liability where it cannot
          lawfully be limited.
        </p>
        <p>
          We may revise these terms as the service changes. The updated date above indicates the
          latest revision. Continued use after an update means you accept the revised terms.
        </p>
      </section>
      <section id="contact">
        <span className="public-legal-index">05 / CONTACT</span>
        <h2>Get in touch</h2>
        <p>
          Questions about these terms may be submitted through the official project support
          channel or the authenticated Basarat application.
        </p>
      </section>
    </PolicyLayout>
  )
}

export default function LegalPages({ page }) {
  return page === 'privacy' ? <PrivacyPage /> : <TermsPage />
}
