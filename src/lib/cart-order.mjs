// New arrivals and Undo use the same newest-first cart order.
export const prependCartItem = (cart, item) => [item, ...cart]
export const undoNewestItem = cart => cart.slice(1)
