import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import type { RecordData } from "./journey-store";

const stripeKey=process.env.STRIPE_SECRET_KEY?.trim();
export const stripeAvailable=Boolean(stripeKey?.startsWith("sk_test_"));
export function stripe() {
  if (!stripeAvailable) throw Error("X1 requires a Stripe sandbox key");
  return new Stripe(stripeKey!, {timeout:7500,maxNetworkRetries:1});
}
export function localCheckout(t:RecordData,declined:boolean) {
  if (declined) return "Test payment declined. Choose approval to try again.";
  t.payment={provider:"x1-sandbox",status:"paid",reference:"test_"+randomUUID(),amount:t.fare*100,updated:Date.now()};
  t.stage="complete";
}

export async function openCheckout(t:RecordData,origin:string) {
  const sdk=stripe();
  const session=t.stripeSession
    ? await sdk.checkout.sessions.retrieve(t.stripeSession)
    : await sdk.checkout.sessions.create({
      mode:"payment",client_reference_id:t.id,
      line_items:[{quantity:1,price_data:{currency:"inr",unit_amount:t.fare*100,product_data:{name:"X1 ride · sandbox only"}}}],
      success_url:origin+"/demo?payment=return",cancel_url:origin+"/demo?payment=cancel",
      metadata:{ride:t.id},
    },{idempotencyKey:"x1-checkout-"+t.id+"-"+t.revision});
  if (session.livemode || session.client_reference_id!==t.id || session.currency!=="inr" ||
      session.amount_total!==t.fare*100 || !session.url || !session.url.startsWith("https://checkout.stripe.com/")) return null;
  t.stripeSession=session.id;
  return session.url;
}

// Browser redirects and webhook payloads only trigger a provider read.
// Never accept a fare, charge ID or payment status supplied by a client.
export async function reconcile(t:RecordData) {
  if (!t.stripeSession) throw Error("No pending checkout");
  const session=await stripe().checkout.sessions.retrieve(t.stripeSession,{expand:["payment_intent.latest_charge"]});
  if (session.livemode || session.client_reference_id!==t.id || session.currency!=="inr" || session.amount_total!==t.fare*100)
    throw Error("Checkout mismatch");
  if (session.status==="expired" && !t.payment) { delete t.stripeSession; return true; }
  const pi=session.payment_intent;
  if (session.payment_status!=="paid" || !pi || typeof pi==="string" || pi.status!=="succeeded" || pi.livemode ||
      pi.amount_received!==t.fare*100 || pi.currency!=="inr") return false;
  const charge=pi.latest_charge;
  if (!charge || typeof charge==="string" || !charge.paid || charge.livemode) return false;
  const refunded=charge.refunded && charge.amount_refunded===t.fare*100;
  if (t.payment && (!refunded || t.payment.status==="refunded")) return false;
  t.payment={provider:"stripe-test",reference:pi.id,amount:t.fare*100,status:refunded?"refunded":"paid",updated:Date.now()};
  if (t.stage!=="complete") t.since=Date.now();
  t.stage="complete";
  return true;
}
export async function refund(t:RecordData) {
  if (!t.payment || t.payment.status!=="paid") return;
  if (t.payment.provider==="stripe-test") {
    const result=await stripe().refunds.create({payment_intent:t.payment.reference,amount:t.payment.amount},
      {idempotencyKey:"x1-refund-"+t.id});
    if (result.amount!==t.payment.amount || result.currency!=="inr" || !["succeeded","pending"].includes(result.status??""))
      throw Error("Refund failed");
    t.payment.status=result.status==="succeeded"?"refunded":"refund-pending";
  } else t.payment.status="refunded";
  t.payment.updated=Date.now();
}
