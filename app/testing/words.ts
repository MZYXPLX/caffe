import { screen } from '@testing-library/react-native';

type Node = { props?: Record<string, unknown>; children?: unknown[] | null } | string | null;

/** Every line on the screen, seen, spoken or waiting in an empty field. */
export function wordsOnScreen(): string[] {
  const found: string[] = [];
  const walk = (node: Node | Node[]) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null) return;
    if (typeof node === 'string') return void found.push(node);
    for (const prop of ['accessibilityLabel', 'accessibilityHint', 'placeholder']) {
      const said = node.props?.[prop];
      if (typeof said === 'string') found.push(said);
    }
    const children = (node.children ?? []) as Node[];
    // One text in pieces reads as one line.
    if (children.length && children.every((c) => typeof c === 'string')) {
      found.push(children.join(''));
    } else children.forEach(walk);
  };
  walk(screen.toJSON() as unknown as Node);
  return found;
}
