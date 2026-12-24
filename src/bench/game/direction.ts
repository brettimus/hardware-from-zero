/** How the player checks the direction of a part that is on the board, seen from the parts side. Full sentences, about marks that stay in view. */
import type { PartType } from '../contract';

export function directionCheck(ref: string, part: PartType): string {
  switch (part.kind) {
    case 'led':
      return part.package === 'led-5mm'
        ? 'The long lead goes to the + print. The flat side of the LED is at the other side.'
        : 'The mark on the LED must be at the thick line on the board.';
    case 'diode': return `The band on ${ref} must be at the thick line on the board.`;
    case 'capacitor': return `The stripe on ${ref} marks its minus side. The stripe must be away from the + on the board.`;
    // The print shows only a dot, next to pin 1. An IC hides it, but the notch of its socket is at the same end.
    case 'socket': return `The notch of ${ref} must be at the end with the dot on the board.`;
    case 'ic':
      return part.package === 'dip-8' ? `The notch of ${ref} must be at the notch of the socket.` : `The dot on ${ref} must be at the dot on the board.`;
    case 'mosfet': case 'transistor': case 'regulator':
      if (part.package === 'to-220') return `The printed side of ${ref} must face the letters G, D and S on the board.`;
      break;
    case 'holder': case 'connector': return `The plus side of ${ref} must be at the + on the board.`;
    case 'wire': return 'The red wire must be at the + on the board.';
    case 'module': return `The dot on ${ref} must be at the dot on the board.`;
    case 'sensor': return `The pin names on ${ref} must be next to the same names on the board.`;
  }
  return `The mark on ${ref} must be at the mark on the board.`;
}
