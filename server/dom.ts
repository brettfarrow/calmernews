import { parseDocument } from 'htmlparser2';
import { selectAll } from 'css-select';
import { getAttributeValue, removeElement, textContent } from 'domutils';
import render from 'dom-serializer';
import type { AnyNode, Element } from 'domhandler';

export type Nodes = Element[];

export const parse = (html: string) => parseDocument(html);
export const find = (query: string, root: AnyNode | AnyNode[]): Nodes =>
  selectAll(query, root);
// Mirrors cheerio: text joins every match, attr and html read the first.
export const text = (nodes: Nodes) => nodes.map(textContent).join('');
export const attr = (nodes: Nodes, name: string) =>
  nodes[0] ? getAttributeValue(nodes[0], name) : undefined;
export const html = (nodes: Nodes) =>
  nodes[0] ? render(nodes[0].children) : null;
export const remove = (nodes: Nodes) => nodes.forEach(removeElement);
export function nextElement(node: Element): Element | null {
  let next = node.next;
  while (next && next.type !== 'tag') next = next.next;
  return (next as Element) ?? null;
}
