/**
 * CI guard: every `.d.ts` in `packages/backstage/dist` must import only
 * specifiers a consumer can resolve, and every exported entry must
 * type-check with `skipLibCheck: false` (see `publishedDeclarations.ts`).
 * Run after `yarn cli build` from the repo root.
 */
import path from 'path'
import {
  checkPublishedDeclarations,
  formatProblems,
  typecheckPublishedDeclarations,
} from './publishedDeclarations'

const packageRoot = path.join(__dirname, '..', 'packages/backstage')

const unresolved = checkPublishedDeclarations(packageRoot)
if (unresolved.length > 0) {
  console.error(
    `Published declarations of @unseenco/backstage have ${unresolved.length} unresolvable import(s):\n` +
      formatProblems(unresolved),
  )
  process.exit(1)
}

const typeErrors = typecheckPublishedDeclarations(packageRoot)
if (typeErrors.length > 0) {
  console.error(
    `Published declarations of @unseenco/backstage have ${typeErrors.length} type error(s) with skipLibCheck: false:\n` +
      formatProblems(typeErrors),
  )
  process.exit(1)
}

console.log(
  'Published declarations resolve against package exports and type-check.',
)
