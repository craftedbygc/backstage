/**
 * Keeps the packages under `backstage/` from importing each other at runtime.
 * Type-only imports and re-exports are allowed.
 *
 * Options: `{forbidden, message}`, where `forbidden` is a regex that matches the
 * import paths to report.
 */
module.exports = {
  meta: {
    type: 'problem',
    schema: [
      {
        type: 'object',
        properties: {
          forbidden: {type: 'string'},
          message: {type: 'string'},
        },
        required: ['forbidden', 'message'],
        additionalProperties: false,
      },
    ],
  },
  create: (context) => {
    const {forbidden, message} = context.options[0]
    const regex = new RegExp(forbidden)

    const check = (node) => {
      if (node.importKind === 'type' || node.exportKind === 'type') return
      if (!node.source || !regex.test(node.source.value)) return
      context.report({node, message})
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    }
  },
}
