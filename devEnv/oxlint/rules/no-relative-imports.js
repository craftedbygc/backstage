const path = require('path')

const repoRoot = path.resolve(__dirname, '../../..')

// @todo find and acknowledge the original source of this (it was a github gist)
// @todo this rule is clearly ignoring a bunch of files that do have parent
// relative paths but don't get caught.

const replace = {
  meta: {
    type: 'layout',
    fixable: 'code',
    schema: [
      {
        type: 'object',
        properties: {
          method: {
            type: 'string',
            enum: ['all', 'only-parent'],
          },
          aliases: {
            type: 'array',
            minItems: 1,
            items: {
              properties: {
                name: {
                  type: 'string',
                },
                path: {
                  type: 'string',
                },
              },
              required: ['name', 'path'],
              additionalProperties: false,
            },
          },
        },
        required: ['aliases'],
        additionalProperties: false,
      },
    ],
    messages: {
      'can-replace':
        'Relative import found. Run autofix to replace these relative imports!',
      'cannot-replace':
        'Relative import found. No alias has been defined which matches this import path',
    },
  },
  create: (context) => {
    return {
      ImportDeclaration: (node) => {
        evaluateImport(node, getConfiguration(context), context)
      },
    }
  },
}

function evaluateImport(node, config, context) {
  const {
    source: {value, range, loc},
  } = node
  if (value.startsWith('./') && config.replaceMethod === 'only-parent') {
    return
  } else if (!value.startsWith('../')) {
    return
  }

  let canFix = false
  const currentFileDirectory = path.dirname(context.filename)
  for (const alias of config.replaceAliases) {
    const {replaceDir, replaceWith} = alias
    const fullImportPath = path.resolve(currentFileDirectory, value)

    if (fullImportPath.startsWith(replaceDir)) {
      canFix = true

      context.report({
        messageId: 'can-replace',
        loc,
        fix: (fixer) =>
          fixer.replaceTextRange(
            range,
            `'${fullImportPath.replace(replaceDir, replaceWith).replaceAll('\\', '/')}'`,
          ),
      })

      break
    }
  }

  if (!canFix) {
    context.report({
      messageId: 'cannot-replace',
      loc,
    })
  }
}

function getConfiguration(context) {
  const options = {
    method: 'only-parent',
    ...context.options[0],
  }

  return {
    replaceMethod: options.method,
    replaceAliases: options.aliases.map((alias) => ({
      replaceDir: path.resolve(repoRoot, alias.path),
      replaceWith: alias.name,
    })),
  }
}

module.exports = replace
