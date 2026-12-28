; Addresses and colours shared by all Atari-side sources.
;
; System variables and registers: The Concise Atari ST Reference Guide,
; appendix A (system variables) and appendix B (configuration registers).

_membot         equ     $432            ; .l  bottom of free memory
_memtop         equ     $436            ; .l  top of free memory
_bootdev        equ     $446            ; .w  drive the ROM booted from

palette         equ     $ffff8240       ; 16 words, colour 0 is also the border
PALETTE_COLOURS equ     16

; Every state the machine can end up in before there is a picture fills the
; whole screen with one colour, so that a person and a test can both tell which
; one it is. These four and the success colour are listed in
; docs/boot-process.md.
COLOUR_RUNNING  equ     $0070           ; green:   the demo's entry point ran
COLOUR_CRASHED  equ     $0700           ; red:     a CPU exception
COLOUR_NO_ROOM  equ     $0077           ; cyan:    load range is not free memory
COLOUR_NO_READ  equ     $0770           ; yellow:  the disk could not be read
COLOUR_BAD_DATA equ     $0707           ; magenta: payload checksum is wrong
