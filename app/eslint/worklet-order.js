// A lint rule of our own: a worklet of a file may only use what stands above it.
//
// The build hands a worklet what it uses at the moment the file is read from top to bottom. Something that
// stands further down is not there yet: on a phone it is silently `undefined` for good, and in a browser the
// app does not start at all.
const isWorklet = (fn) =>
  /Function/.test(fn?.type ?? '') &&
  fn.body.type === 'BlockStatement' &&
  fn.body.body[0]?.type === 'ExpressionStatement' &&
  fn.body.body[0].expression.value === 'worklet';

module.exports = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      later: "'{{name}}' stands below this worklet, which gets it as undefined: move it up.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    /** Made anew each time it is needed, inside a component or a hook: by then the whole file is read. */
    const madeLater = (fn) =>
      sourceCode.getAncestors(fn).some((one) => /Function/.test(one.type) && !isWorklet(one));
    const check = (fn) => {
      if (!isWorklet(fn) || madeLater(fn)) return;
      const inside = (node) => node.range[0] >= fn.range[0] && node.range[1] <= fn.range[1];
      for (const reference of sourceCode.getScope(fn.body).through) {
        const made = reference.resolved?.defs[0];
        if (!made || inside(made.name) || made.name.range[0] < fn.range[0]) continue;
        if (made.type !== 'Variable' && !isWorklet(made.node)) continue;
        context.report({
          node: reference.identifier,
          messageId: 'later',
          data: { name: reference.identifier.name },
        });
      }
    };
    return {
      FunctionDeclaration: check,
      FunctionExpression: check,
      ArrowFunctionExpression: check,
    };
  },
};
