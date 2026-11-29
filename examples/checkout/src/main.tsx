import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useFeedback } from "@hintstitch/react";
import "./style.css";
function Checkout() {
  const { open } = useFeedback({ projectId: "atlas" });
  return (
    <>
      <nav>◈ Atlas</nav>
      <main>
        <small>Order summary</small>
        <h1>Checkout</h1>
        <aside>
          <b>Field notebook</b>
          <span>$18.00</span>
        </aside>
        <label>
          Email
          <input defaultValue="visitor@example.org" />
        </label>
        <label>
          Shipping address
          <input defaultValue="123 Main Street" />
        </label>
        <section data-hintstitch-private>Payment · Card ending in 4242</section>
        <p>Shipping included</p>
        <aside>
          <b>Total</b>
          <b>$18.00</b>
        </aside>
      </main>
      <button data-hintstitch-ignore="" onClick={() => void open()}>
        Give feedback
      </button>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Checkout />
  </StrictMode>,
);
