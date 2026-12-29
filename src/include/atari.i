; Addresses and colours shared by all Atari-side sources.
;
; System variables and registers: The Concise Atari ST Reference Guide,
; appendix A (system variables) and appendix B (configuration registers).

_membot         equ     $432            ; .l  bottom of free memory
_memtop         equ     $436            ; .l  top of free memory
_phystop        equ     $42e            ; .l  end of RAM
_bootdev        equ     $446            ; .w  drive the ROM booted from
_frclock        equ     $466            ; .l  vertical blanks since power-on

video_base_high equ     $ffff8201       ; .b  screen address, bits 16 to 23
video_base_low  equ     $ffff8203       ; .b  screen address, bits 8 to 15
video_count_mid equ     $ffff8207       ; .b  read only: address being displayed, bits 8 to 15
video_count_low equ     $ffff8209       ; .b  read only: address being displayed, bits 0 to 7
sync_mode       equ     $ffff820a       ; .b  bit 1: 50 Hz, bit 0: external sync
SYNC_50HZ       equ     2
shift_mode      equ     $ffff8260       ; .b  bits 0-1: resolution
SHIFT_LOW       equ     0               ; 320 x 200, 4 planes

psg_select      equ     $ffff8800       ; .b  write: register number, read: its value
psg_data        equ     $ffff8802       ; .b  write: value for the selected register
PSG_MIXER       equ     7               ; bits 0-2 tone off, 3-5 noise off, 6-7 port directions
MIXER_PORTS     equ     %11000000
MIXER_ALL_OFF   equ     %00111111
PSG_PORT_A      equ     14
PORT_A_DRIVES   equ     %00000110       ; 0 selects drive A (bit 1), B (bit 2)

mfp_mask_a      equ     $fffffa13       ; .b  1 lets an interrupt through: timers A, B
mfp_mask_b      equ     $fffffa15       ; .b  the same: timers C, D, keyboard, ...

hbl_vector      equ     $68             ; .l  level 2 autovector, horizontal blank
vbl_vector      equ     $70             ; .l  level 4 autovector, vertical blank

palette         equ     $ffff8240       ; 16 words, colour 0 is also the border
PALETTE_COLOURS equ     16

; Everything that can go wrong fills the whole screen with one colour, so that
; a person and a test can both tell what it was. docs/boot-process.md lists
; them.
COLOUR_CRASHED  equ     $0700           ; red:     a CPU exception
COLOUR_NO_ROOM  equ     $0077           ; cyan:    not enough free memory
COLOUR_NO_READ  equ     $0770           ; yellow:  the disk could not be read
COLOUR_BAD_DATA equ     $0707           ; magenta: payload checksum is wrong
COLOUR_BAD_EFFECT equ   $0730           ; orange:  an effect wrote beyond its memory

; Where the boot sector looks for a loading screen, from the load address on: 16
; colours and 32000 bytes for 320 x 200. tools/disk/format.ts has the same numbers.
LOADING_COLOURS equ     $e0
LOADING_PICTURE equ     $100
