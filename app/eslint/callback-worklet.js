// A lint rule of our own: what `timeTo` calls at the end of an animation has to be a worklet, and say so.
//
// The build marks a function given to `withTiming` by itself, and not one given to a helper of ours. Without
// the mark the animation's own thread cannot call it: the app went empty six seconds after every banner,
// while every test passed.
const isFunction = (node) => /Function/.test(node?.type ?? '');
const HELPERS = new Set(['timeTo']);

const marked = (fn) =>
  fn.body.type === 'BlockStatement' &&
  fn.body.body[0]?.type === 'ExpressionStatement' &&
  fn.body.body[0].expression.value === 'worklet';

module.exports = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      unmarked: "The animation's thread calls this at the end: begin it with 'worklet'.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    const madeAs = (node) => {
      for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
        const one = scope.set.get(node.name)?.defs[0]?.node;
        if (one) return one.type === 'VariableDeclarator' ? one.init : one;
      }
      return null;
    };
    const check = (node) => {
      if (!node) return;
      if (node.type === 'ConditionalExpression') {
        check(node.consequent);
        check(node.alternate);
        return;
      }
      const fn = node.type === 'Identifier' ? madeAs(node) : node;
      if (isFunction(fn) && !marked(fn)) context.report({ node, messageId: 'unmarked' });
    };
    return {
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && HELPERS.has(node.callee.name))
          check(node.arguments[4]);
      },
    };
  },
};
