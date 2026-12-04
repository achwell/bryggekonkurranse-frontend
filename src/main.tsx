import { AppErrorBoundary, AppErrorPage } from "@/app/RouteError";
import { getLanguage } from "@/i18n/language";
import { loadMessages, t } from "@/i18n/messages";

import "@/styles/tailwind.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { RouterProvider } from "react-router/dom";
import "@/styles/styles.scss";

const root = document.getElementById("root")
if (!root) throw new Error("Missing root element")

const reactRoot = createRoot(root)
const start = async () => {
  const language = getLanguage()
  document.documentElement.lang = language === "nb" ? "nb" : "en-GB"
  try {
    await loadMessages(language)
  } catch (error) {
    console.error("Could not load translations", error)
    reactRoot.render(
      <div role="alert">
        <p>{language === "nb" ? "Kunne ikke laste inn språk. Prøv igjen." : "Could not load language. Try again."}</p>
        <button type="button" onClick={() => void start()}>
          {language === "nb" ? "Prøv igjen" : "Try again"}
        </button>
      </div>,
    )
    return
  }
    try {
        const [{ router }, { store }] = await Promise.all([import("@/app/router"), import("@/app/store")]);
        document.title = t("appTitle");
        reactRoot.render(
            <StrictMode>
                <AppErrorBoundary>
                    <Provider store={store}>
                        <RouterProvider router={router} />
                    </Provider>
                </AppErrorBoundary>
            </StrictMode>
        );
    } catch (error) {
        console.error("Could not start the app", error);
        reactRoot.render(<AppErrorPage />);
    }
}
void start()
