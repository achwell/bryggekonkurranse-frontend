import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Provider } from "react-redux"
import { RouterProvider } from "react-router/dom"

import { router } from "@/app/router"
import { store } from "@/app/store"
import { getLanguage } from "@/i18n/language"
import { t } from "@/i18n/messages"

import "@/styles/tailwind.css"
import "@/styles/styles.scss"

document.documentElement.lang = getLanguage() === "nb" ? "nb" : "en-GB"
document.title = t("appTitle")

const root = document.getElementById("root")
if (!root) throw new Error("Missing root element")

createRoot(root).render(
  <StrictMode>
    <Provider store={store}>
      <div className="grid min-h-dvh content-start px-2 py-3 sm:px-4 sm:py-5 lg:px-6">
        <RouterProvider router={router} />
      </div>
    </Provider>
  </StrictMode>,
)
