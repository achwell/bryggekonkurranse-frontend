import { createBrowserRouter, Navigate } from "react-router"

import { t } from "@/i18n/messages"

import { Layout } from "./Layout"
import { paths } from "./paths"

export const router = createBrowserRouter([
  {
    Component: Layout,
    hydrateFallbackElement: <output className="block">{t("loadingPage")}</output>,
    children: [
      { index: true, element: <Navigate to={paths.login} replace /> },
      { path: paths.login, lazy: () => import("@/app/routes/LoginRoute") },
      { path: paths.forgotPassword, lazy: () => import("@/app/routes/PasswordResetRoute") },
      { path: paths.resetPassword, lazy: () => import("@/app/routes/PasswordResetRoute") },
      { path: paths.registration, lazy: () => import("@/app/routes/RegistrationRoute") },
      { path: paths.account, lazy: () => import("@/app/routes/AccountRoute") },
      { path: paths.competitions, lazy: () => import("@/app/routes/CompetitionsRoute") },
      { path: paths.styleGuidelines, lazy: () => import("@/app/routes/StyleGuidelinesRoute") },
      { path: paths.adminUsers, lazy: () => import("@/app/routes/AdminUsersRoute") },
      { path: "*", element: <Navigate to={paths.home} replace /> },
    ],
  },
])
