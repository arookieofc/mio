type AvlNodeShape<Node> = {
  height: number
  left?: Node
  right?: Node
}

export const avlHeight = (node: { height: number } | undefined): number => node?.height ?? 0

export function createAvlBalance<Node extends AvlNodeShape<Node>>(
  update: (node: Node) => Node,
  clone: (node: Node) => Node = (node) => node
): (node: Node) => Node {
  function rotateLeft(node: Node): Node {
    node = clone(node)
    const next = clone(node.right!)
    node.right = next.left
    next.left = update(node)
    return update(next)
  }

  function rotateRight(node: Node): Node {
    node = clone(node)
    const next = clone(node.left!)
    node.left = next.right
    next.right = update(node)
    return update(next)
  }

  return function balance(node: Node): Node {
    update(node)
    if (avlHeight(node.left) - avlHeight(node.right) > 1) {
      if (avlHeight(node.left!.right) > avlHeight(node.left!.left)) {
        node.left = rotateLeft(node.left!)
      }
      return rotateRight(node)
    }
    if (avlHeight(node.right) - avlHeight(node.left) > 1) {
      if (avlHeight(node.right!.left) > avlHeight(node.right!.right)) {
        node.right = rotateRight(node.right!)
      }
      return rotateLeft(node)
    }
    return node
  }
}
