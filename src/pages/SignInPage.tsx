import { useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import {
  ApiError,
  registerAccount,
  signInWithPasskey,
  signInWithRecovery,
  type CreatedAccount,
} from "../lib/api";
import PageHeader from "../components/PageHeader";
import { useRecord } from "../state/RecordContext";

function safeTarget(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  /* URL parsers normalise backslashes to slashes, so "/\\evil.example" would
     turn into a protocol-relative redirect. Control characters are no better.
     Keep the post-sign-in redirect on this app. */
  if (/[\\\u0000-\u001f\u007f]/.test(value) || value.startsWith("/signin")) {
    return "/";
  }
  return value;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    /* This mirror has no account service. Say so instead of showing a raw
       status code, and keep the way back on screen. */
    if (error.status === 404) {
      return "Accounts are not available on this site yet.";
    }
    return error.message;
  }
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "The passkey prompt was cancelled or timed out.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "The passkey step did not finish. Try again.";
}

export default function SignInPage() {
  const { profile, hydrated, accountsAvailable } = useRecord();
  const [params] = useSearchParams();
  const target = safeTarget(params.get("returnTo"));
  const supportsPasskeys =
    typeof window !== "undefined" && typeof window.PublicKeyCredential !== "undefined";

  const [mode, setMode] = useState<"create" | "signin">(() =>
    params.get("mode") === "signin" || params.get("returnTo") ? "signin" : "create",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"create" | "passkey" | "recovery" | null>(null);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const [copied, setCopied] = useState(false);
  const [recovery, setRecovery] = useState("");

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!supportsPasskeys) {
      setError("Passkeys are not available in this browser.");
      return;
    }
    setBusy("create");
    try {
      const result = await registerAccount(name, email);
      setCreated(result);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(null);
    }
  }

  async function usePasskey() {
    setError("");
    if (!supportsPasskeys) {
      setError("Passkeys are not available in this browser. Use a recovery key instead.");
      return;
    }
    setBusy("passkey");
    try {
      await signInWithPasskey();
      window.location.assign(target);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(null);
    }
  }

  async function useRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy("recovery");
    try {
      await signInWithRecovery(recovery);
      window.location.assign(target);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(null);
    }
  }

  async function copyRecovery() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.recoveryCode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function switchMode(next: "create" | "signin") {
    setMode(next);
    setError("");
  }

  if (!hydrated && typeof window !== "undefined") {
    return <div className="content-page auth-page auth-page--panel" aria-busy="true" />;
  }

  if (profile && !created) {
    return <Navigate to={target} replace />;
  }

  /* A site with no account service says so, in the same words as the saved
     page, instead of showing a form that cannot work. The form stays for a
     site with a service. */
  if (!accountsAvailable) {
    return (
      <div className="content-page">
        <PageHeader
          eyebrow="Account"
          title={
            <>
              Your <span className="display-italic">account.</span>
            </>
          }
        />
        <p>
          Accounts are not available on this site yet. The catalogue, the map
          and every place page stay open without one.
        </p>
        <div className="form-actions">
          <Link to="/places" className="button button--bright">
            Browse places
          </Link>
        </div>
      </div>
    );
  }

  const title =
    target.startsWith("/saved") || target.startsWith("/collections") ? (
    <>
      Your saved <span className="display-italic">lists.</span>
    </>
  ) : (
    <>
      Your <span className="display-italic">account.</span>
    </>
  );

  return (
    <div className="content-page auth-page auth-page--panel">
      <section className="auth-panel">
        <header className="auth-panel__head">
          <p className="eyebrow">Passkey account</p>
          <h1>{title}</h1>
        </header>

        {created ? (
          <>
            <p className="eyebrow">Recovery key</p>
            <h2>Save this key.</h2>
            <p className="auth-lede">
              Shown once. It is the only way back if you lose this device.
            </p>
            <code className="recovery-code" data-testid="recovery-code">
              {created.recoveryCode}
            </code>
            <div className="form-actions">
              <button type="button" className="button" onClick={() => void copyRecovery()}>
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                className="button button--bright"
                onClick={() => window.location.assign(target)}
              >
                I saved it
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="auth-tabs" role="tablist" aria-label="Account">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "create"}
                className={mode === "create" ? "is-active" : ""}
                onClick={() => switchMode("create")}
              >
                New account
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signin"}
                className={mode === "signin" ? "is-active" : ""}
                onClick={() => switchMode("signin")}
              >
                Sign in
              </button>
            </div>

            <div className="auth-panel__body" role="tabpanel">
              {mode === "create" ? (
                <>
                  <form className="auth-form" onSubmit={create}>
                    <label className="form-field">
                      <span>Name</span>
                      <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="name"
                        maxLength={80}
                        required
                      />
                    </label>
                    <label className="form-field">
                      <span>Email (optional)</span>
                      <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        autoComplete="email"
                        maxLength={254}
                      />
                    </label>
                    <button
                      type="submit"
                      className="button button--bright button--full"
                      disabled={busy !== null}
                    >
                      {busy === "create" ? "Waiting for your device…" : "Create account"}
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="button button--bright button--full auth-passkey"
                    onClick={() => void usePasskey()}
                    disabled={busy !== null}
                  >
                    {busy === "passkey" ? "Waiting for your device…" : "Continue with a passkey"}
                  </button>
                  <details className="auth-recovery">
                    <summary>Use a recovery key</summary>
                    <form onSubmit={useRecovery}>
                      <label className="form-field">
                        <span>Recovery key</span>
                        <input
                          value={recovery}
                          onChange={(event) => setRecovery(event.target.value)}
                          autoComplete="off"
                          spellCheck={false}
                          placeholder="Paste your key"
                        />
                      </label>
                      <button
                        type="submit"
                        className="button button--full"
                        disabled={busy !== null || recovery.trim().length < 20}
                      >
                        {busy === "recovery" ? "Checking…" : "Continue with key"}
                      </button>
                    </form>
                  </details>
                </>
              )}

              {!supportsPasskeys ? (
                <p className="form-error" role="alert">
                  This browser does not support passkeys.
                </p>
              ) : null}
              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
            </div>

            <p className="auth-browse">
              <Link to="/">Browse without an account</Link>
            </p>
          </>
        )}
      </section>
    </div>
  );
}
