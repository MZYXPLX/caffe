// A lint rule of our own: a style may not read a shared value inside a function that it calls.
//
// Reanimated runs a style again when a value changes that it can see in the style itself. One that is read
// in a function made in the same component stays unseen: the photo piles stood still under the finger, and
// every picture and every test was fine.
const HOOKS = new Set([
  'useAnimatedStyle',
  'useDerivedValue',
  'useAnimatedProps',
  'useAnimatedReaction',
]);
const isFunction = (node) => /Function/.test(node?.type ?? '');

/** Walks `node`, and not into what `skip` holds back. */
function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const next = node[key];
    if (Array.isArray(next)) next.forEach((one) => walk(one, visit));
    else if (next && typeof next === 'object') walk(next, visit);
  }
}

/** The names whose shared value is read in there: `x.value` and `x.get()`. */
function reads(body) {
  const names = new Set();
  walk(body, (node) => {
    if (node.type !== 'MemberExpression' || node.computed || node.object.type !== 'Identifier')
      return;
    const called = node.parent?.type === 'CallExpression' && node.parent.callee === node;
    const written = node.parent?.type === 'AssignmentExpression' && node.parent.left === node;
    if (
      (node.property.name === 'value' && !called && !written) ||
      (node.property.name === 'get' && called)
    )
      names.add(node.object.name);
  });
  return names;
}

module.exports = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      hidden:
        'Reanimated does not see "{{value}}", which "{{name}}" reads: read it in the style and hand it over.',
    },
  },
  create(context) {
    const { scopeManager } = context.sourceCode;
    const find = (from, name) => {
      for (let scope = from; scope; scope = scope.upper) {
        const one = scope.set.get(name);
        if (one) return one;
      }
      return null;
    };
    return {
      CallExpression(node) {
        if (node.callee.type !== 'Identifier' || !HOOKS.has(node.callee.name)) return;
        const style = node.arguments[0];
        if (!isFunction(style)) return;
        const seen = reads(style.body);
        const inside = scopeManager.acquire(style);
        walk(style.body, (call) => {
          if (call.type !== 'CallExpression' || call.callee.type !== 'Identifier') return;
          const { name } = call.callee;
          const made = find(inside, name)?.defs[0]?.node;
          let body = made?.type === 'VariableDeclarator' ? made.init : made;
          // useCallback(() => ..., [])
          if (body?.type === 'CallExpression') body = body.arguments[0];
          if (!isFunction(body)) return;
          const own = scopeManager.acquire(body);
          for (const value of reads(body.body)) {
            const from = find(own, value);
            // Its own parameter or variable, or something that the style reads itself.
            if (!from || from.scope === own || seen.has(value)) continue;
            context.report({ node: call, messageId: 'hidden', data: { name, value } });
          }
        });
      },
    };
  },
};
