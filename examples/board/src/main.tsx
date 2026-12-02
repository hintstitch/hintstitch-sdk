import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { MessageCircle } from "lucide-react";
import { useFeedback } from "@hintstitch/react";
import wave from "./wave.png";
import "./style.css";

function HelloHintstitch() {
  const [waves, setWaves] = useState(0);
  const { open } = useFeedback({
    buildId: import.meta.env.VITE_HINTSTITCH_BUILD_ID,
    context: () => ({ waves }),
    projectId: "atlas",
    serverUrl: import.meta.env.VITE_HINTSTITCH_SERVER_URL || "http://localhost:8080",
  });

  return (
    <>
      <main>
        <img key={waves} className={waves ? "hand waving" : "hand"} src={wave} alt="" />
        <h1>Hello, world.</h1>
        <button className="wave" onClick={() => setWaves(n => n + 1)}>Wave back</button>
        <span role="status" className="sr-only">{waves > 0 && `Wave received (${waves}).`}</span>
      </main>
      <button className="feedback" data-hintstitch-ignore="" onClick={open}>
        <MessageCircle size={19} aria-hidden="true" /> Feedback
      </button>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><HelloHintstitch /></StrictMode>);
