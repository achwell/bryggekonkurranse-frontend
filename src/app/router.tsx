import { type ComponentType, lazy, Suspense } from "react"
import { createBrowserRouter } from "react-router"

import { Forbidden, Unauthorized } from "@/app/routes/HttpStatusRoutes"
import { NotFound } from "@/app/routes/NotFound"
import { t } from "@/i18n/messages"

import { Layout } from "./Layout"
import { paths } from "./paths"
import {
  AdminUsersRouteError,
  AppErrorPage,
  CompetitionRouteError,
  RouteError,
  StyleGuidelinesRouteError,
} from "./RouteError"

const page = (load: () => Promise<{ Component: ComponentType }>) => {
  const Page = lazy(async () => ({ default: (await load()).Component }))
  return (
    <Suspense fallback={<output className="block">{t("loadingPage")}</output>}>
      <Page />
    </Suspense>
  )
}

export const router = createBrowserRouter([
  {
    Component: Layout,
    ErrorBoundary: AppErrorPage,
    hydrateFallbackElement: <output className="block">{t("loadingPage")}</output>,
    children: [
      { index: true, ErrorBoundary: RouteError, element: page(() => import("@/app/routes/HomeRoute")) },
      { path: paths.login, ErrorBoundary: RouteError, element: page(() => import("@/app/routes/LoginRoute")) },
      {
        path: paths.forgotPassword,
        ErrorBoundary: RouteError,
        element: page(() => import("@/app/routes/PasswordResetRoute")),
      },
      {
        path: paths.resetPassword,
        ErrorBoundary: RouteError,
        element: page(() => import("@/app/routes/PasswordResetRoute")),
      },
      {
        path: paths.registration,
        ErrorBoundary: RouteError,
        element: page(() => import("@/app/routes/RegistrationRoute")),
      },
      {
        path: paths.createOrganization,
        ErrorBoundary: RouteError,
        element: page(() => import("@/app/routes/RegistrationRoute")),
      },
      { path: paths.account, ErrorBoundary: RouteError, element: page(() => import("@/app/routes/AccountRoute")) },
      { path: paths.unauthorized, ErrorBoundary: RouteError, element: <Unauthorized /> },
      { path: paths.forbidden, ErrorBoundary: RouteError, element: <Forbidden /> },
      { path: paths.notFound, ErrorBoundary: RouteError, element: <NotFound /> },
      {
        path: paths.competitions,
        ErrorBoundary: CompetitionRouteError,
        element: page(() => import("@/app/routes/CompetitionsRoute")),
      },
      {
        path: paths.styleGuidelines,
        ErrorBoundary: StyleGuidelinesRouteError,
        element: page(() => import("@/app/routes/StyleGuidelinesRoute")),
      },
      {
        path: paths.adminUsers,
        ErrorBoundary: AdminUsersRouteError,
        element: page(() => import("@/app/routes/AdminUsersRoute")),
      },
      {
        path: paths.adminOrganizations,
        ErrorBoundary: AdminUsersRouteError,
        element: page(() => import("@/app/routes/AdminOrganizationsRoute")),
      },
      { path: "*", Component: NotFound, ErrorBoundary: RouteError },
    ],
  },
])
