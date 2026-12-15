import { useState } from "react";
import { Keyboard, Pressable, StyleSheet } from "react-native";
import { Check, CircleCheck, Star, Wallet } from "lucide-react-native";
import { labels, type Snapshot } from "../../shared/journey";
import { openingBalance, paymentLabel, ratingLabels, rupees } from "../../shared/checkout";
import { useRide } from "../src/ride-context";
import { usePreferences } from "../src/preferences";
import { colors } from "../src/theme";
import { ui } from "./DemoScreenFrame";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Text } from "./ui/text";
import { View } from "./ui/view";
import { DriverAvatar } from "./DriverAvatar";

export function RideCheckout({ trip, onFinish }: { trip: Snapshot; onFinish?:()=>void }) {
  const ride = useRide();
  const { prefs } = usePreferences();
  const [stars, setStars] = useState(0);
  const [note, setNote] = useState("");
  const [details, setDetails] = useState(false);
  const balance = trip.walletBalance ?? prefs.credit?.balance ?? openingBalance;
  const walletAvailable = trip.walletBalance !== undefined;
  const short = walletAvailable && balance < trip.fare;
  const paid = trip.stage === "complete";
  const receipt = trip.payment;
  function finish(withRating: boolean) {
    Keyboard.dismiss();
    void ride.finishRide(withRating ? stars : undefined, note, onFinish);
  }
  return <>
    <View style={s.steps}>
      <Check size={14} color={colors.green}/><Text style={s.step}>Ride</Text>
      <View style={s.line}/>
      {paid && <Check size={14} color={colors.green}/>}<Text style={s.step}>Payment</Text>
      <View style={s.line}/><Text style={[s.step,!paid && {color:colors.muted}]}>Rating</Text>
    </View>
    {ride.notice!==labels[trip.stage] && <Text accessibilityLiveRegion="polite" style={ui.muted}>{ride.notice}</Text>}
    {!paid ? <>
      <View style={s.ticket}>
        <View style={ui.row}>
          <View style={{flex:1}}>
            <Text style={ui.muted}>Fare due · Demo</Text>
            <Text style={s.total}>{rupees(trip.fare)}</Text>
          </View>
          <DriverAvatar driver={ride.driver} size={46}/>
        </View>
        <Text style={ui.muted}>{trip.driver} · {trip.candidate.id}</Text>
        <View style={s.divider}/>
        {[trip.pickup,trip.destination].map((place,i)=><View key={i} style={ui.row}>
          <View style={[s.dot,i===1 && {backgroundColor:colors.red,borderRadius:2}]}/>
          <Text numberOfLines={2} style={s.place}>{place.name}</Text>
        </View>)}
      </View>
      {walletAvailable && <View style={[ui.card,ui.row,{flexWrap:"wrap"}]}>
        <Wallet color={colors.green} size={22}/>
        <View style={{flexGrow:1}}>
          <Text style={ui.bold}>X1 Wallet</Text>
          <Text style={ui.muted}>{rupees(balance)} available</Text>
        </View>
        {short ? <Text style={ui.muted}>Low balance</Text> : <View>
          <Text style={ui.muted}>After payment</Text>
          <Text style={ui.bold}>{rupees(balance-trip.fare)}</Text>
        </View>}
      </View>}
      {trip.paymentPending ?
        <Button loading={ride.busy} onPress={()=>ride.act("reconcile")}>Recover payment receipt</Button> :
        !walletAvailable ? <Button loading={ride.busy} onPress={()=>ride.act("checkout")}>Simulate payment · {rupees(trip.fare)}</Button> :
        <Button loading={ride.busy} disabled={short && !trip.walletPending} onPress={ride.checkout}>
          {trip.walletPending?"Resume payment":"Pay "+rupees(trip.fare)+" with wallet"}
        </Button>}
      {short && !trip.walletPending && !trip.paymentPending &&
        <Button disabled={ride.busy} variant="outline" onPress={()=>ride.act("checkout")}>Use test payment instead</Button>}
      <Text style={[ui.muted,s.center]}>Demo credits only. No real money moves.</Text>
    </> : <>
      <View style={[s.ticket,ui.row]} accessibilityLiveRegion="polite">
        <CircleCheck size={32} color={colors.green}/>
        <View style={{flex:1}}>
          <Text style={ui.title}>{rupees(trip.fare)} {receipt?.status==="refund-pending"?"refund pending":receipt?.status ?? "paid"}</Text>
          <Text style={ui.muted}>{paymentLabel(receipt?.provider)}{receipt?.provider==="x1-wallet" && " · "+rupees(balance)+" left"}</Text>
        </View>
      </View>
      {!trip.rating && <>
        <Text style={[ui.bold,s.center]}>How was your ride with {trip.driver}?</Text>
        <View style={s.stars}>
          {[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={n+(n===1?" star":" stars")}
            accessibilityState={{selected:n===stars}} disabled={ride.busy} onPress={()=>setStars(n)} style={s.star}>
            <Star size={31} strokeWidth={1.7} color={stars>=n?"#ffca55":colors.muted} fill={stars>=n?"#ffca55":"transparent"}/>
          </Pressable>)}
        </View>
        <Text accessibilityLiveRegion="polite" style={[ui.muted,s.center]}>{stars?ratingLabels[stars]:"Tap a star to rate"}</Text>
        <Input variant="outline" accessibilityLabel="Review" placeholder="Leave a note (optional)"
          value={note} maxLength={500} onChangeText={setNote} editable={!ride.busy}/>
        <Button loading={ride.busy} disabled={!stars} onPress={()=>finish(true)}>Submit rating & finish</Button>
      </>}
      <Button variant="secondary" disabled={ride.busy} onPress={()=>finish(false)}>
        {trip.rating?"Book another ride":"Skip rating & finish"}
      </Button>
      <Button variant="ghost" accessibilityState={{expanded:details}} onPress={()=>setDetails(!details)}>
        {"Receipt · X1-"+trip.id.slice(0,8)}
      </Button>
      {details && <View style={ui.card}>
        <Text style={ui.muted}>{trip.pickup.name} → {trip.destination.name}</Text>
        <Text selectable style={ui.muted}>{receipt?.reference}</Text>
        {receipt?.status==="paid" && receipt.provider!=="stripe-test" &&
          <Button variant="outline" disabled={ride.busy} onPress={()=>ride.act("refund")}>{"Refund test payment · "+rupees(trip.fare)}</Button>}
      </View>}
    </>}
  </>;
}

const s=StyleSheet.create({
  steps:{flexDirection:"row",alignItems:"center",gap:5},
  step:{fontSize:12,color:colors.green,fontWeight:"600"},
  line:{flex:1,height:1,backgroundColor:"#3a4b41"},
  ticket:{padding:16,gap:7,backgroundColor:"#132c20",borderRadius:18,borderWidth:1,borderColor:"#335243"},
  total:{fontSize:34,fontWeight:"700",letterSpacing:-1,color:colors.text},
  divider:{height:1,backgroundColor:"#ffffff24",marginVertical:5},
  dot:{width:8,height:8,borderRadius:4,backgroundColor:colors.green},
  place:{flex:1,fontSize:14,color:colors.text},
  stars:{flexDirection:"row",justifyContent:"center",alignItems:"center"},
  star:{flex:1,maxWidth:56,minHeight:46,alignItems:"center",justifyContent:"center"},
  center:{textAlign:"center"},
});
