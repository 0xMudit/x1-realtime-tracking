"use client";

import { useEffect, useRef, useState } from "react";
import { getApps, initializeApp } from "firebase/app";
import { deleteUser, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type Auth, type User } from "firebase/auth";
import { ChevronDown, X } from "lucide-react";
import styles from "./google-account.module.css";

function loadAuth() {
  const config = process.env.NEXT_PUBLIC_X1_FIREBASE;
  if (!config) return null;
  const app = getApps().find(app => app.name === "x1-account") ?? initializeApp(JSON.parse(config), "x1-account");
  return getAuth(app);
}

function GoogleIcon() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.74 3.27-8.09Z"/>
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"/>
    <path fill="#FBBC05" d="M5.84 14.1a6.61 6.61 0 0 1 0-4.2V7.06H2.15a11 11 0 0 0 0 9.88Z"/>
    <path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.85 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"/>
  </svg>;
}

export default function GoogleAccount({ standalone = false }: { standalone?: boolean }) {
  const [auth, setAuth] = useState<Auth | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    // Embedded browsers cannot complete Google OAuth. Android has a native Account tab.
    if (/; wv\)/.test(navigator.userAgent)) return;
    try {
      const instance = loadAuth();
      if (!instance) return;
      let first = true;
      return onAuthStateChanged(instance, current => {
        setAuth(instance);
        setUser(current);
        setConfirming(false);
        if (first) setBusy(false);
        first = false;
      });
    } catch {
      // Keep guest access available when browser storage or Firebase is unavailable.
      return;
    }
  }, []);

  function showMessage(text: string) {
    setMessage(text);
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  async function run(action: "login" | "logout" | "delete") {
    if (!auth || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (action === "login") {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        await signInWithPopup(auth, provider);
      } else if (action === "logout") {
        await signOut(auth);
      } else if (user && confirming) {
        await deleteUser(user);
        showMessage("Your X1 account has been deleted. You’re back in guest mode.");
        return;
      }
      dialog.current?.close();
    } catch (error) {
      const code = (error as {code?: string})?.code;
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
      setConfirming(false);
      if (code === "auth/popup-blocked") showMessage("Allow pop-ups for this site and try again, or continue as a guest.");
      else if (code === "auth/requires-recent-login") showMessage("Sign out and sign back in before deleting your X1 account.");
      else showMessage("Couldn’t complete that request. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!auth) return <span className={styles.guest}>Guest mode</span>;
  return <div className={styles.account}>
    {user ? <button type="button" className={styles.profile} aria-haspopup="dialog" aria-label="Manage X1 account"
      onClick={()=>dialog.current?.showModal()}>
      <b>{(user.displayName || user.email || "X").slice(0,1).toUpperCase()}</b>
      <span>{user.displayName || user.email || "Manage account"}</span><ChevronDown size={16}/>
    </button> :
    <button type="button" disabled={busy} className={styles.google} onClick={()=>void run("login")} aria-label="Continue with Google">
      <GoogleIcon/>{busy ? "Signing in…" : "Continue with Google"}
    </button>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="x1-account-title" onClose={()=>{setConfirming(false);setMessage("");}}>
      <button type="button" className={styles.close} aria-label="Close" onClick={()=>dialog.current?.close()}><X size={18}/></button>
      <h2 id="x1-account-title">{confirming ? "Delete X1 account?" : user ? "Your X1 account" : "Guest mode"}</h2>
      {user && <><strong>{user.displayName}</strong><p>{user.email}</p></>}
      {message && <p role="status">{message}</p>}
      {user && (confirming ? <>
        <p>This permanently deletes your X1 sign-in profile. Your Google account, local ride data and separate Convoy memberships stay unchanged.</p>
        <button type="button" className={styles.action} disabled={busy} onClick={()=>setConfirming(false)}>Cancel</button>
        <button type="button" className={styles.remove} disabled={busy} onClick={()=>void run("delete")}>Permanently delete X1 account</button>
      </> : <>
        <p>Signed in with Google. Ride data and demo credit stay separate from your account.</p>
        {!standalone && <a href="/account" target="_blank" rel="noopener noreferrer">Account privacy</a>}
        <button type="button" className={styles.action} disabled={busy} onClick={()=>void run("logout")}>Sign out</button>
        <button type="button" className={styles.remove} disabled={busy} onClick={()=>setConfirming(true)}>Delete X1 account</button>
      </>)}
      {!user && <button type="button" className={styles.action} onClick={()=>dialog.current?.close()}>Continue as guest</button>}
    </dialog>
  </div>;
}
