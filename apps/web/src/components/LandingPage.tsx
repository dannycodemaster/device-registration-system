import digitalSolutionsLogo from '../assets/digital-solutions-logo.png';
import type { CSSProperties } from 'react';

type LandingPageProps = {
  onRegisterGadgets: () => void;
};

export default function LandingPage({
  onRegisterGadgets,
}: LandingPageProps) {
  return (
    <main className="gadget-landing">
      <header className="landing-header">
        <a
          aria-label="Device Registry home"
          className="landing-brand"
          href="#top"
        >
          <img
            alt=""
            aria-hidden="true"
            src={digitalSolutionsLogo}
          />
          <span>Device Registry</span>
        </a>

        <button
          className="landing-cta"
          onClick={onRegisterGadgets}
          type="button"
        >
          Register your gadgets
          <span aria-hidden="true">→</span>
        </button>
      </header>

      <section className="landing-hero" id="top">
        <aside className="landing-index" aria-label="Landing page sections">
          <a className="active" href="#top">Register</a>
          <a href="#manage">Manage</a>
          <a href="#protect">Protect</a>
          <a href="#track">Track</a>
        </aside>

        <div className="landing-copy">
          <div className="landing-eyebrow">
            <span>DEVICE MANAGEMENT</span>
            <span>01 / 04</span>
          </div>
          <h1>
            Know every
            <br />
            <span>gadget.</span>
          </h1>
          <p>
            Register, organize and protect every phone, laptop and device
            from one secure workspace.
          </p>
          <button
            className="landing-explore"
            onClick={onRegisterGadgets}
            type="button"
          >
            Explore dashboard
            <span aria-hidden="true">↗</span>
          </button>
        </div>

        <div className="landing-preview" id="manage" aria-label="Device registry preview">
          <div className="preview-topbar">
            <div className="preview-brand">
              <span className="preview-brand-mark">D</span>
              Device Registry
            </div>
            <div className="preview-user">SA</div>
          </div>

          <div className="preview-layout">
            <aside className="preview-sidebar">
              <span className="preview-nav active">Overview</span>
              <span className="preview-nav">Devices</span>
              <span className="preview-nav">Registered users</span>
              <span className="preview-nav">Reports</span>
            </aside>

            <div className="preview-content">
              <div className="preview-heading">
                <div>
                  <span>WORKSPACE OVERVIEW</span>
                  <strong>Device inventory</strong>
                </div>
                <span className="preview-status">Live</span>
              </div>

              <div className="preview-stats">
                <article>
                  <span>Registered devices</span>
                  <strong>248</strong>
                  <small>+12 this month</small>
                </article>
                <article>
                  <span>Awaiting review</span>
                  <strong>16</strong>
                  <small>Needs attention</small>
                </article>
              </div>

              <div className="preview-chart">
                <div className="preview-chart-heading">
                  <span>Inventory activity</span>
                  <span>Last 30 days</span>
                </div>
                <div className="chart-bars" aria-hidden="true">
                  {[58, 72, 46, 84, 64, 92, 76, 48, 68, 88, 74, 96].map(
                    (height, index) => (
                      <span
                        key={index}
                        style={{ '--bar-height': `${height}%` } as CSSProperties}
                      />
                    ),
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="landing-metrics" id="protect">
          <article>
            <span>01</span>
            <strong>Register</strong>
            <p>Add every device in seconds.</p>
          </article>
          <article id="track">
            <span>02</span>
            <strong>Track</strong>
            <p>Keep ownership and status current.</p>
          </article>
          <article>
            <span>03</span>
            <strong>Protect</strong>
            <p>Stay ahead of lost or stolen devices.</p>
          </article>
        </div>
      </section>
    </main>
  );
}
