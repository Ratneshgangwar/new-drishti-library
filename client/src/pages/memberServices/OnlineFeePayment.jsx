import {useState} from "react";
import api from "../../services/api";

let checkoutScript;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!checkoutScript) {
    checkoutScript = new Promise((resolve,reject)=>{
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = resolve;
      script.onerror = () => {script.remove(); checkoutScript = null; reject(new Error("Could not load Razorpay. Check your connection."));};
      document.head.appendChild(script);
    });
  }
  return checkoutScript;
}
export default function OnlineFeePayment({cycle,onReceipt,reload}) {
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const max = (cycle?.maxPayment || 0)/100;
  if (max < 1) return null;

  async function start(event) {
    event.preventDefault();
    if (busy) return;
    const amount = new FormData(event.currentTarget).get("amount");
    setBusy(true);
    setMessage("");
    try {
      await loadCheckout();
      const {data} = await api.post("/payments/razorpay/orders",{amount,from:cycle.from,expectedBalance:cycle.maxPayment});
      const checkout = new window.Razorpay({
        key:data.key, amount:data.amount, currency:"INR", order_id:data.orderId,
        name:"New Drishti Library", description:"Student membership fees",
        modal:{ondismiss:()=>{setBusy(false);reload();}},
        handler:async response=>{
          try {
            const result = await api.post("/payments/razorpay/verify",response);
            onReceipt(result.data);
          } catch {
            setMessage("Payment confirmation is pending. Refresh My receipts before paying again. Payment reference: "+response.razorpay_payment_id);
          } finally {setBusy(false); reload();}
        }
      });
      checkout.open();
    } catch (error) {
      setMessage(error.response?.data?.message || error.message || "Could not open checkout.");
      setBusy(false);
    }
  }
  return <form className="ms-fields" onSubmit={start}>
    <label>Amount to pay (₹)<input required type="number" step="0.01" min="1" max={max} name="amount" defaultValue={max}/></label>
    <small>Payments cover the oldest outstanding fee period first.</small>
    <button disabled={busy}>{busy ? "Checkout in progress…" : "Pay with Razorpay"}</button>
    {message && <p role="status">{message}</p>}
  </form>;
}
