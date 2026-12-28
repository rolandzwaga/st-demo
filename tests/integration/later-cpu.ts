/**
 * Instruction forms of the 68010 and 68020 that rg-asm assembles for the 68000
 * without a diagnostic (found with 0.14.35). The 68000 does not have them.
 */
export const notYetRejected: readonly string[] = [
  'extb.l  d0',
  'move.w  ccr,d0',
  'link.l  a6,#-4',
  'chk.l   d0,d1',
];
