import Link from "next/link";
import GoogleAccount from "@/components/google-account";

export const metadata = { title: "Account privacy and deletion · X1 Kashmir" };

export default function AccountPage() {
  return <main className="mx-auto max-w-xl px-6 py-14 text-sm leading-6 text-neutral-300">
    <Link className="text-emerald-300" href="/">← Back to X1 Kashmir</Link>
    <h1 className="my-6 text-3xl font-semibold text-white">Your X1 account</h1>
    <p className="mb-6">You can use X1 as a guest. The first time you continue with Google, Firebase creates your X1 profile. Choose the same Google account to sign in again.</p>
    <GoogleAccount standalone />
    <h2 className="mt-9 mb-3 text-xl font-semibold text-white">What gets saved?</h2>
    <p>Firebase Authentication stores your user ID, name, email and Google profile photo URL. X1 never requests access to your Gmail messages. Ride history, demo credit and Convoy access stay separate from your sign-in profile.</p>
    <h2 className="mt-8 mb-3 text-xl font-semibold text-white">Delete your X1 account</h2>
    <p>Sign in above, open your profile and choose <strong>Delete X1 account</strong>. Confirm to remove your Firebase sign-in profile. On Android, the same option is under Account. Your Google account stays intact.</p>
    <p className="my-4">To remove shared locations, stop sharing and leave or end your convoy. Clear Android receipts in Activity. Signing out leaves device data in place.</p>
    <p>Need help with account deletion? Email <a className="text-emerald-300 underline" href="mailto:0xmudit@gmail.com">0xmudit@gmail.com</a> from the address you used to sign in. Never send passwords or verification codes.</p>
  </main>;
}
