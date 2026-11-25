import { statSync } from "node:fs"
import { dirname, isAbsolute, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const sourceRoot = fileURLToPath(new URL("./src/", import.meta.url))

const quoteSpecifier = (value) =>
  "'" + JSON.stringify(value).slice(1, -1).replaceAll('\\"', '"').replaceAll("'", "\\'") + "'"

export const frontendStyle = {
  meta: { name: "frontend-style" },
  rules: {
    "cross-directory-imports": {
      meta: { fixable: "code" },
      create: (context) => {
        const checkSource = (source) => {
          const value =
            source?.type === "TemplateLiteral" && source.expressions.length === 0
              ? source.quasis[0].value.cooked
              : source?.value
          if (typeof value !== "string") return

          const path = value.split(/[?#]/, 1)[0]
          const target = resolve(dirname(context.filename), path)
          const crossesDirectory =
            path === "." ||
            path === ".." ||
            path.startsWith("../") ||
            (path.startsWith("./") &&
              (path.slice(2).includes("/") || statSync(target, { throwIfNoEntry: false })?.isDirectory()))

          if (!crossesDirectory) return

          const targetFromRoot = relative(sourceRoot, target)
          if (isAbsolute(targetFromRoot) || targetFromRoot === ".." || targetFromRoot.startsWith(".." + sep)) {
            context.report({ node: source, message: "The @/ alias only resolves paths inside src/." })
            return
          }

          const suffix = value.slice(path.length)
          const trailingSlash = targetFromRoot && path.endsWith("/") ? "/" : ""
          const specifier = "@/" + targetFromRoot.split(sep).join("/") + trailingSlash + suffix
          context.report({
            node: source,
            message: "Use the @/ alias for imports across directories.",
            fix: (fixer) => fixer.replaceText(source, quoteSpecifier(specifier)),
          })
        }

        return {
          ImportDeclaration: (node) => checkSource(node.source),
          ExportNamedDeclaration: (node) => checkSource(node.source),
          ExportAllDeclaration: (node) => checkSource(node.source),
          ImportExpression: (node) => checkSource(node.source),
          TSImportType: (node) => checkSource(node.source ?? node.argument?.literal ?? node.argument),
          TSExternalModuleReference: (node) => checkSource(node.expression),
        }
      },
    },
    "arrow-functions": {
      create: (context) => {
        const report = (node) => context.report({ node, message: "Use an arrow function." })

        return {
          FunctionDeclaration: report,
          FunctionExpression: (node) => {
            const kind = node.parent.kind
            if (kind !== "constructor" && kind !== "get" && kind !== "set") report(node)
          },
        }
      },
    },
  },
}

export default frontendStyle
