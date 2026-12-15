import {load,save} from "@/lib/journey-store";
import {reconcile,stripe,stripeAvailable} from "@/lib/payments";

export async function POST(req:Request) {
  const key=process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeAvailable || !key) return new Response("Sandbox webhook disabled",{status:503});
  let event;
  try {
    event=stripe().webhooks.constructEvent(await req.text(),req.headers.get("stripe-signature")||"",key);
  } catch { return new Response("Invalid signature",{status:400}); }
  if (event.livemode) return new Response("Test events only",{status:400});
  if (event.type!=="checkout.session.completed" && event.type!=="checkout.session.expired") return new Response(null,{status:204});
  const session=event.data.object;
  const id=session.client_reference_id;
  if (!id || !/^[a-f0-9-]{36}$/.test(id)) return new Response(null,{status:204});
  try {
    const entry=await load(id);
    if (!entry || entry.value.expires<=Date.now() || entry.value.stripeSession!==session.id) return new Response(null,{status:204});
    const trip=entry.value;
    if (await reconcile(trip)) {
      trip.revision++;
      if (!await save(trip,entry.etag)) return new Response("Retry",{status:503});
    }
    return new Response(null,{status:204});
  } catch { return new Response("Retry",{status:503}); }
}
