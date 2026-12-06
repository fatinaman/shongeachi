import "@fontsource-variable/source-sans-3/wght.css";
import "@fontsource/cormorant-garamond/latin-700.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { takeSupabaseRedirect } from "./pages/public/SignIn";

// Before the router reads the address: a Supabase sign-in link may have come back with a token in it.
takeSupabaseRedirect();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
