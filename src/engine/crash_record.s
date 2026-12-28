; Where exceptions.s records a crash. Include it directly after the payload's
; first instruction, a bra.w: it is then always at LOAD_ADDRESS + 4, where a
; test or a person in the debugger can find it.
crash_vector:   dc.w    0               ; + 4  vector number, 0: no crash
crash_sr:       dc.w    0               ; + 6  status register
crash_pc:       dc.l    0               ; + 8  program counter
crash_access:   dc.l    0               ; +12  address, bus and address error only
crash_registers: ds.l   16              ; +16  d0-d7, a0-a7
